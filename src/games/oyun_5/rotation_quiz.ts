import {
  ALL_FACE_IDS,
  FACE_BASES,
  IDENTITY_ORIENTATION,
  applyOrientation,
  eq3,
  rotateOrientation90
} from './cube_math';
import {
  FACE_SEAL_MAP,
  OPPOSITE_SEAL_MAP,
  SEAL_LABELS_TR
} from './difficulty_config';
import { SeededRng } from './maze_seed';
import type {
  CubeOrientation,
  IntVec3,
  MentalRotationQuestion,
  MentalRotationQuestionType,
  QuizOption,
  SealId,
  TurnCommand
} from './types';

export const TURN_META: Record<
  TurnCommand,
  { axis: IntVec3; sign: 1 | -1; label: string; arrow: string; hintShort: string }
> = {
  // Right-hand rule verified against cube_math:
  // cross([0,0,-1], [0,1,0]) = [1,0,0] (+Y -> +X: Top moves RIGHT)
  TURN_RIGHT: { axis: [0, 0, -1], sign: 1, label: 'sağa', arrow: '→', hintShort: 'Üst → Sağ' },
  TURN_LEFT: { axis: [0, 0, 1], sign: 1, label: 'sola', arrow: '←', hintShort: 'Üst → Sol' },
  TURN_FRONT: { axis: [1, 0, 0], sign: 1, label: 'öne', arrow: '↓', hintShort: 'Üst → Ön' },
  TURN_BACK: { axis: [-1, 0, 0], sign: 1, label: 'arkaya', arrow: '↑', hintShort: 'Üst → Arka' }
};

export const ALL_TURN_COMMANDS: readonly TurnCommand[] = [
  'TURN_RIGHT',
  'TURN_LEFT',
  'TURN_FRONT',
  'TURN_BACK'
];

const ALL_SEALS: readonly SealId[] = ['star', 'moon', 'drop', 'flame', 'leaf', 'crystal'];

const WORLD_DIRS: readonly { key: string; label: string; vec: IntVec3 }[] = [
  { key: 'top', label: 'Üstte', vec: [0, 1, 0] },
  { key: 'bottom', label: 'Altta', vec: [0, -1, 0] },
  { key: 'front', label: 'Önde', vec: [0, 0, 1] },
  { key: 'back', label: 'Arkada', vec: [0, 0, -1] },
  { key: 'right', label: 'Sağda', vec: [1, 0, 0] },
  { key: 'left', label: 'Solda', vec: [-1, 0, 0] }
];

/** Clone a CubeOrientation safely so quiz computations NEVER mutate live game state */
export function cloneOrientation(ori: CubeOrientation): CubeOrientation {
  return {
    x: [ori.x[0], ori.x[1], ori.x[2]],
    y: [ori.y[0], ori.y[1], ori.y[2]],
    z: [ori.z[0], ori.z[1], ori.z[2]]
  };
}

/** Find which SealId currently faces the given world unit vector under `ori` */
export function getSealFacingWorld(ori: CubeOrientation, worldVec: IntVec3): SealId {
  for (const fid of ALL_FACE_IDS) {
    const worldNormal = applyOrientation(ori, FACE_BASES[fid].normal);
    if (eq3(worldNormal, worldVec)) {
      return FACE_SEAL_MAP[fid];
    }
  }
  throw new Error(`No seal facing ${worldVec.join(',')}`);
}

/** Find which world direction label a SealId currently occupies under `ori` */
export function getWorldDirOfSeal(ori: CubeOrientation, seal: SealId): { key: string; label: string; vec: IntVec3 } {
  for (const d of WORLD_DIRS) {
    if (getSealFacingWorld(ori, d.vec) === seal) {
      return d;
    }
  }
  throw new Error(`Seal ${seal} not mapped in orientation`);
}

/** Apply a sequence of world turn commands onto a TEMPORARY copy of `ori` */
export function simulateTurns(
  baseOrientation: CubeOrientation,
  turns: readonly TurnCommand[]
): CubeOrientation {
  let sim = cloneOrientation(baseOrientation);
  for (const cmd of turns) {
    const meta = TURN_META[cmd];
    sim = rotateOrientation90(sim, meta.axis, meta.sign);
  }
  return sim;
}

function buildSealOptions(correct: SealId, rng: SeededRng): QuizOption[] {
  const distractors = ALL_SEALS.filter((s) => s !== correct);
  rng.shuffle(distractors);
  const picked: SealId[] = [correct, distractors[0], distractors[1]];
  rng.shuffle(picked);
  return picked.map((sid) => ({
    id: sid,
    label: SEAL_LABELS_TR[sid],
    sealId: sid,
    isCorrect: sid === correct
  }));
}

/**
 * Generates a mathematically verified mental rotation question from a REAL cube orientation.
 * Guaranteed: 3 distinct options, exactly 1 correct answer, zero mutation to caller's orientation.
 */
export function generateQuizQuestion(
  type: MentalRotationQuestionType,
  baseOrientation: CubeOrientation,
  seed: number,
  idSuffix = '0'
): MentalRotationQuestion {
  const rng = new SeededRng(seed);
  const oriCopy = cloneOrientation(baseOrientation);
  const topSeal = getSealFacingWorld(oriCopy, [0, 1, 0]);
  const frontSeal = getSealFacingWorld(oriCopy, [0, 0, 1]);

  if (type === 'OPPOSITE_FACE') {
    const refSeal = rng.pick([topSeal, frontSeal, getSealFacingWorld(oriCopy, [1, 0, 0])]);
    const correct = OPPOSITE_SEAL_MAP[refSeal];
    return {
      id: `q-opp-${idSuffix}-${seed}`,
      type,
      prompt: `${SEAL_LABELS_TR[refSeal]} mührünün karşısında hangi mühür bulunur?`,
      contextSeal: refSeal,
      contextLabel: `Referans: ${SEAL_LABELS_TR[refSeal]}`,
      turns: [],
      options: buildSealOptions(correct, rng),
      explanation: `${SEAL_LABELS_TR[refSeal]} ve ${SEAL_LABELS_TR[correct]} her zaman karşılıklı yüzlerde kalır.`
    };
  }

  if (type === 'SINGLE_TURN') {
    const turn = rng.pick(ALL_TURN_COMMANDS);
    const meta = TURN_META[turn];
    const preview = simulateTurns(oriCopy, [turn]);
    const correct = getSealFacingWorld(preview, [0, 1, 0]);
    return {
      id: `q-1t-${idSuffix}-${seed}`,
      type,
      prompt: `Üstte ${SEAL_LABELS_TR[topSeal]} varken küpü ${meta.label} çevirirsek hangi mühür üstte olur?`,
      contextSeal: topSeal,
      contextLabel: `Üst: ${SEAL_LABELS_TR[topSeal]} • Ön: ${SEAL_LABELS_TR[frontSeal]}`,
      turns: [turn],
      options: buildSealOptions(correct, rng),
      explanation: `Küpü ${meta.label} (${meta.hintShort}) çevirdiğimizde ${SEAL_LABELS_TR[correct]} üstte yer alır.`,
      previewOrientation: preview
    };
  }

  if (type === 'POSITION_PREDICT') {
    // Rotate temporary copy so a chosen seal moves to FRONT (+Z), then ask where another seal ends up
    const refSeal = topSeal;
    const preview = simulateTurns(oriCopy, ['TURN_FRONT']);
    const otherCandidates = ALL_SEALS.filter((s) => s !== refSeal);
    const targetSeal = rng.pick(otherCandidates);
    const dirInfo = getWorldDirOfSeal(preview, targetSeal);
    const distractors = WORLD_DIRS.filter((d) => d.key !== dirInfo.key);
    rng.shuffle(distractors);
    const pickedDirs = [dirInfo, distractors[0], distractors[1]];
    rng.shuffle(pickedDirs);

    return {
      id: `q-pos-${idSuffix}-${seed}`,
      type,
      prompt: `${SEAL_LABELS_TR[refSeal]} öne geldiğinde ${SEAL_LABELS_TR[targetSeal]} hangi yönde kalır?`,
      contextSeal: refSeal,
      contextLabel: `Üst: ${SEAL_LABELS_TR[topSeal]} → Ön`,
      turns: ['TURN_FRONT'],
      options: pickedDirs.map((d) => ({
        id: d.key,
        label: d.label,
        isCorrect: d.key === dirInfo.key
      })),
      explanation: `${SEAL_LABELS_TR[refSeal]} öne getirildiğinde ${SEAL_LABELS_TR[targetSeal]} ${dirInfo.label.toLowerCase()} kalır.`,
      previewOrientation: preview
    };
  }

  // DOUBLE_TURN: two non-cancelling consecutive turns (guaranteed meaningful 2-step visualization!)
  const first = rng.pick(ALL_TURN_COMMANDS);
  const cancels: Record<TurnCommand, TurnCommand> = {
    TURN_RIGHT: 'TURN_LEFT',
    TURN_LEFT: 'TURN_RIGHT',
    TURN_FRONT: 'TURN_BACK',
    TURN_BACK: 'TURN_FRONT'
  };
  const secondPool = ALL_TURN_COMMANDS.filter((c) => c !== cancels[first] && c !== first);
  const second = rng.pick(secondPool);
  const m1 = TURN_META[first];
  const m2 = TURN_META[second];
  const preview = simulateTurns(oriCopy, [first, second]);
  const correct = getSealFacingWorld(preview, [0, 1, 0]);

  return {
    id: `q-2t-${idSuffix}-${seed}`,
    type: 'DOUBLE_TURN',
    prompt: `Üstte ${SEAL_LABELS_TR[topSeal]} varken küpü önce ${m1.label}, sonra ${m2.label} çevirirsek hangi mühür üstte olur?`,
    contextSeal: topSeal,
    contextLabel: `Üst: ${SEAL_LABELS_TR[topSeal]} • Ön: ${SEAL_LABELS_TR[frontSeal]}`,
    turns: [first, second],
    options: buildSealOptions(correct, rng),
    explanation: `Önce ${m1.label} (${m1.hintShort}), sonra ${m2.label} (${m2.hintShort}) çevirince ${SEAL_LABELS_TR[correct]} üstte olur.`,
    previewOrientation: preview
  };
}

/** Verify structural and mathematical correctness of any generated quiz question */
export function verifyQuizQuestion(
  q: MentalRotationQuestion,
  baseOrientation: CubeOrientation = IDENTITY_ORIENTATION
): string[] {
  const errors: string[] = [];
  if (q.options.length !== 3) {
    errors.push(`Expected 3 options, got ${q.options.length}`);
  }
  const ids = new Set(q.options.map((o) => o.id));
  if (ids.size !== q.options.length) {
    errors.push('Duplicate quiz option IDs');
  }
  const correctOpts = q.options.filter((o) => o.isCorrect);
  if (correctOpts.length !== 1) {
    errors.push(`Expected exactly 1 correct answer, got ${correctOpts.length}`);
    return errors;
  }
  const correct = correctOpts[0];

  if (q.type === 'OPPOSITE_FACE' && q.contextSeal) {
    const expected = OPPOSITE_SEAL_MAP[q.contextSeal];
    if (correct.sealId !== expected) {
      errors.push(`Opposite mismatch: expected ${expected}, got ${correct.sealId}`);
    }
  } else if ((q.type === 'SINGLE_TURN' || q.type === 'DOUBLE_TURN') && q.turns.length > 0) {
    const sim = simulateTurns(baseOrientation, q.turns);
    const expected = getSealFacingWorld(sim, [0, 1, 0]);
    if (correct.sealId !== expected) {
      errors.push(`Turn mismatch for [${q.turns.join(',')}]: expected ${expected}, got ${correct.sealId}`);
    }
  } else if (q.type === 'POSITION_PREDICT' && q.turns.length > 0 && q.previewOrientation) {
    const sim = simulateTurns(baseOrientation, q.turns);
    const matchingSeal = getSealFacingWorld(
      sim,
      WORLD_DIRS.find((d) => d.key === correct.id)?.vec ?? [0, 1, 0]
    );
    if (!q.prompt.includes(SEAL_LABELS_TR[matchingSeal])) {
      errors.push(`Position predict mismatch: direction ${correct.id} has ${matchingSeal}`);
    }
  }

  return errors;
}
