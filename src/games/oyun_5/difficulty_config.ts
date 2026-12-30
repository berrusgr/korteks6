import type {
  DifficultyLevel,
  FaceId,
  GridSize,
  LevelDefinition,
  SealId
} from './types';

export const SEAL_LABELS_TR: Record<SealId, string> = {
  star: 'Yıldız',
  moon: 'Ay',
  drop: 'Damla',
  flame: 'Alev',
  leaf: 'Yaprak',
  crystal: 'Kristal'
};

export const SEAL_COLORS: Record<SealId, string> = {
  star: '#FACC15',
  moon: '#A78BFA',
  drop: '#38BDF8',
  flame: '#FB923C',
  leaf: '#4ADE80',
  crystal: '#F472B6'
};

export const SEAL_FACE_MAP: Record<SealId, FaceId> = {
  star: 'TOP',
  moon: 'BOTTOM',
  drop: 'FRONT',
  flame: 'BACK',
  leaf: 'RIGHT',
  crystal: 'LEFT'
};

export const FACE_SEAL_MAP: Record<FaceId, SealId> = {
  TOP: 'star',
  BOTTOM: 'moon',
  FRONT: 'drop',
  BACK: 'flame',
  RIGHT: 'leaf',
  LEFT: 'crystal'
};

/** Physical opposite seal pairs (invariant under all 24 cube rotations) */
export const OPPOSITE_SEAL_MAP: Record<SealId, SealId> = {
  star: 'moon',
  moon: 'star',
  drop: 'flame',
  flame: 'drop',
  leaf: 'crystal',
  crystal: 'leaf'
};

export const OPPOSITE_FACE_MAP: Record<FaceId, FaceId> = {
  TOP: 'BOTTOM',
  BOTTOM: 'TOP',
  FRONT: 'BACK',
  BACK: 'FRONT',
  RIGHT: 'LEFT',
  LEFT: 'RIGHT'
};

export interface DifficultySettings {
  readonly id: DifficultyLevel;
  readonly labelTr: string;
  readonly description: string;
  readonly gridSize: GridSize;
  readonly targetSealCountRange: readonly [number, number];
  readonly minimumRotationsRange: readonly [number, number];
  readonly extraRotationAllowance: number;
  readonly deadEndDensity: number;
  readonly loopProbability: number;
  readonly inspectionLimit: number;
  readonly hintLimit: number;
  readonly orderedDefault: boolean;
  readonly mentalRotationSequenceLength: 1 | 2;
  readonly activeEdgeCount: number;
}

/**
 * Central difficulty configuration for 05 KÜP.
 * Every parameter here actively controls generation, solver budget, inspection, hints, or quizzes.
 */
export const DIFFICULTY_CONFIG: Record<DifficultyLevel, DifficultySettings> = {
  kolay: {
    id: 'kolay',
    labelTr: 'Kolay',
    description: 'Küpü keşfet ve mühürleri bul.',
    gridSize: 5,
    targetSealCountRange: [1, 2],
    minimumRotationsRange: [1, 3],
    extraRotationAllowance: 3,
    deadEndDensity: 0.35,
    loopProbability: 0.38,
    inspectionLimit: Infinity,
    hintLimit: Infinity,
    orderedDefault: false,
    mentalRotationSequenceLength: 1,
    activeEdgeCount: 12
  },
  orta: {
    id: 'orta',
    labelTr: 'Orta',
    description: 'Yönünü belirle ve dönüşlerini planla.',
    gridSize: 7,
    targetSealCountRange: [2, 3],
    minimumRotationsRange: [2, 5],
    extraRotationAllowance: 2,
    deadEndDensity: 0.60,
    loopProbability: 0.24,
    inspectionLimit: 3,
    hintLimit: 3,
    orderedDefault: true,
    mentalRotationSequenceLength: 1,
    activeEdgeCount: 10
  },
  zor: {
    id: 'zor',
    labelTr: 'Zor',
    description: 'Küpü zihninde döndür ve doğru sırayı bul.',
    gridSize: 9,
    targetSealCountRange: [3, 6],
    minimumRotationsRange: [4, 8],
    extraRotationAllowance: 1,
    deadEndDensity: 0.85,
    loopProbability: 0.16,
    inspectionLimit: 1,
    hintLimit: 1,
    orderedDefault: true,
    mentalRotationSequenceLength: 2,
    activeEdgeCount: 8
  }
};

/**
 * 15 level definitions across 3 difficulties (4 normal + 1 surprise placeholder each).
 * Surprise mechanics belong strictly to Faz 5.
 */
export const LEVEL_DEFINITIONS: Record<DifficultyLevel, readonly LevelDefinition[]> = {
  kolay: [
    {
      id: 'kolay-1',
      difficulty: 'kolay',
      index: 1,
      title: 'İlk Keşif',
      isSurprise: false,
      missionType: 'SINGLE_SEAL',
      gridSize: 5,
      startFace: 'TOP',
      targetSeals: ['leaf'],
      orderedCollection: false,
      hideTargetIdentity: false,
      prompt: 'Yaprak mührüne ulaş!',
      minRotationsRange: [1, 1],
      extraRotationAllowance: 3,
      activeEdgeCount: 12,
      closedEdges: [],
      deadEndDensity: 0.35,
      loopProbability: 0.38,
      requireDirectFirstMissionEdge: true,
      questionSchedule: []
    },
    {
      id: 'kolay-2',
      difficulty: 'kolay',
      index: 2,
      title: 'Yeni Bir Yüz',
      isSurprise: false,
      missionType: 'SINGLE_SEAL',
      gridSize: 5,
      startFace: 'TOP',
      targetSeals: ['drop'],
      orderedCollection: false,
      hideTargetIdentity: false,
      prompt: 'Damla mührünü bul!',
      minRotationsRange: [1, 2],
      extraRotationAllowance: 3,
      activeEdgeCount: 12,
      closedEdges: [],
      deadEndDensity: 0.38,
      loopProbability: 0.35,
      requireDirectFirstMissionEdge: false,
      questionSchedule: []
    },
    {
      id: 'kolay-3',
      difficulty: 'kolay',
      index: 3,
      title: 'Görünmeyen Mühür',
      isSurprise: false,
      missionType: 'HIDDEN_FACE',
      gridSize: 5,
      startFace: 'TOP',
      targetSeals: ['moon'],
      orderedCollection: false,
      hideTargetIdentity: false,
      prompt: 'Ay mührüne ulaş!',
      minRotationsRange: [2, 3],
      extraRotationAllowance: 3,
      activeEdgeCount: 12,
      closedEdges: [],
      deadEndDensity: 0.40,
      loopProbability: 0.35,
      requireDirectFirstMissionEdge: false,
      questionSchedule: ['OPPOSITE_FACE']
    },
    {
      id: 'kolay-4',
      difficulty: 'kolay',
      index: 4,
      title: 'İki Mühür',
      isSurprise: false,
      missionType: 'MULTIPLE_SEALS',
      gridSize: 5,
      startFace: 'TOP',
      targetSeals: ['leaf', 'drop'],
      orderedCollection: false,
      hideTargetIdentity: false,
      prompt: 'Yaprak ve Damla mühürlerini topla.',
      minRotationsRange: [2, 3],
      extraRotationAllowance: 3,
      activeEdgeCount: 12,
      closedEdges: [],
      deadEndDensity: 0.40,
      loopProbability: 0.35,
      requireDirectFirstMissionEdge: false,
      questionSchedule: []
    },
    {
      id: 'kolay-s',
      difficulty: 'kolay',
      index: 5,
      title: 'Kayıp Mühür',
      isSurprise: true,
      surpriseTheme: 'Kayıp Mühür',
      missionType: 'HIDDEN_FACE',
      gridSize: 5,
      startFace: 'TOP',
      targetSeals: ['crystal'],
      orderedCollection: false,
      hideTargetIdentity: true,
      prompt: 'Sürpriz bölüm (Faz 5)',
      minRotationsRange: [1, 2],
      extraRotationAllowance: 3,
      activeEdgeCount: 12,
      closedEdges: [],
      deadEndDensity: 0.40,
      loopProbability: 0.30,
      requireDirectFirstMissionEdge: false,
      questionSchedule: []
    }
  ],

  orta: [
    {
      id: 'orta-1',
      difficulty: 'orta',
      index: 1,
      title: 'Karşı Yüz',
      isSurprise: false,
      missionType: 'OPPOSITE_FACE',
      gridSize: 7,
      startFace: 'TOP',
      targetSeals: ['moon'],
      orderedCollection: false,
      hideTargetIdentity: true,
      referenceSeal: 'star',
      prompt: 'Yıldızın karşısındaki mührü bul.',
      minRotationsRange: [2, 4],
      extraRotationAllowance: 2,
      activeEdgeCount: 10,
      closedEdges: [],
      deadEndDensity: 0.58,
      loopProbability: 0.24,
      requireDirectFirstMissionEdge: false,
      questionSchedule: []
    },
    {
      id: 'orta-2',
      difficulty: 'orta',
      index: 2,
      title: 'Doğru Sıra',
      isSurprise: false,
      missionType: 'ORDERED_SEALS',
      gridSize: 7,
      startFace: 'TOP',
      targetSeals: ['drop', 'leaf'],
      orderedCollection: true,
      hideTargetIdentity: false,
      prompt: 'Önce Damla, sonra Yaprak mührünü topla.',
      minRotationsRange: [2, 4],
      extraRotationAllowance: 2,
      activeEdgeCount: 10,
      closedEdges: [],
      deadEndDensity: 0.60,
      loopProbability: 0.24,
      requireDirectFirstMissionEdge: false,
      questionSchedule: ['SINGLE_TURN']
    },
    {
      id: 'orta-3',
      difficulty: 'orta',
      index: 3,
      title: 'Gizli Geçitler',
      isSurprise: false,
      missionType: 'MULTIPLE_SEALS',
      gridSize: 7,
      startFace: 'TOP',
      targetSeals: ['leaf', 'crystal'],
      orderedCollection: false,
      hideTargetIdentity: false,
      prompt: 'Yaprak ve Kristal mühürlerini topla.',
      minRotationsRange: [3, 6],
      extraRotationAllowance: 2,
      activeEdgeCount: 8,
      closedEdges: ['TOP:RIGHT', 'TOP:LEFT'],
      deadEndDensity: 0.62,
      loopProbability: 0.22,
      requireDirectFirstMissionEdge: false,
      questionSchedule: []
    },
    {
      id: 'orta-4',
      difficulty: 'orta',
      index: 4,
      title: 'Üçlü Görev',
      isSurprise: false,
      missionType: 'ORDERED_SEALS',
      gridSize: 7,
      startFace: 'TOP',
      targetSeals: ['drop', 'crystal', 'moon'],
      orderedCollection: true,
      hideTargetIdentity: false,
      prompt: 'Damla, Kristal ve Ay mühürlerini sırayla topla.',
      minRotationsRange: [3, 6],
      extraRotationAllowance: 2,
      activeEdgeCount: 9,
      closedEdges: [],
      deadEndDensity: 0.62,
      loopProbability: 0.22,
      requireDirectFirstMissionEdge: false,
      questionSchedule: ['SINGLE_TURN', 'POSITION_PREDICT']
    },
    {
      id: 'orta-s',
      difficulty: 'orta',
      index: 5,
      title: 'Görünmeyen Yol',
      isSurprise: true,
      surpriseTheme: 'Görünmeyen Yol',
      missionType: 'HIDDEN_FACE',
      gridSize: 7,
      startFace: 'TOP',
      targetSeals: ['flame'],
      orderedCollection: false,
      hideTargetIdentity: true,
      prompt: 'Sürpriz bölüm (Faz 5)',
      minRotationsRange: [2, 4],
      extraRotationAllowance: 2,
      activeEdgeCount: 9,
      closedEdges: [],
      deadEndDensity: 0.62,
      loopProbability: 0.20,
      requireDirectFirstMissionEdge: false,
      questionSchedule: []
    }
  ],

  zor: [
    {
      id: 'zor-1',
      difficulty: 'zor',
      index: 1,
      title: 'Ters Dünya',
      isSurprise: false,
      missionType: 'MULTIPLE_SEALS',
      gridSize: 9,
      startFace: 'TOP',
      targetSeals: ['moon', 'drop', 'leaf'],
      orderedCollection: false,
      hideTargetIdentity: false,
      prompt: 'Ay, Damla ve Yaprak mühürlerini topla.',
      minRotationsRange: [4, 7],
      extraRotationAllowance: 1,
      activeEdgeCount: 7,
      closedEdges: ['TOP:RIGHT', 'FRONT:RIGHT'],
      deadEndDensity: 0.80,
      loopProbability: 0.16,
      requireDirectFirstMissionEdge: false,
      questionSchedule: ['OPPOSITE_FACE']
    },
    {
      id: 'zor-2',
      difficulty: 'zor',
      index: 2,
      title: 'Sınırlı Dönüş',
      isSurprise: false,
      missionType: 'LIMITED_ROTATION',
      gridSize: 9,
      startFace: 'TOP',
      targetSeals: ['drop', 'flame', 'crystal'],
      orderedCollection: true,
      hideTargetIdentity: false,
      prompt: 'Damla, Alev ve Kristal mühürlerini sırayla topla.',
      minRotationsRange: [4, 8],
      extraRotationAllowance: 1,
      activeEdgeCount: 8,
      closedEdges: ['FRONT:LEFT'],
      deadEndDensity: 0.84,
      loopProbability: 0.16,
      requireDirectFirstMissionEdge: false,
      questionSchedule: ['SINGLE_TURN']
    },
    {
      id: 'zor-3',
      difficulty: 'zor',
      index: 3,
      title: 'Zihninde Döndür',
      isSurprise: false,
      missionType: 'ORDERED_SEALS',
      gridSize: 9,
      startFace: 'TOP',
      targetSeals: ['leaf', 'moon', 'drop', 'flame'],
      orderedCollection: true,
      hideTargetIdentity: false,
      prompt: 'Yaprak, Ay, Damla ve Alev mühürlerini sırayla topla.',
      minRotationsRange: [5, 10],
      extraRotationAllowance: 1,
      activeEdgeCount: 8,
      closedEdges: [],
      deadEndDensity: 0.85,
      loopProbability: 0.15,
      requireDirectFirstMissionEdge: false,
      questionSchedule: ['DOUBLE_TURN', 'DOUBLE_TURN']
    },
    {
      id: 'zor-4',
      difficulty: 'zor',
      index: 4,
      title: 'Altı Mühür',
      isSurprise: false,
      missionType: 'ORDERED_SEALS',
      gridSize: 9,
      startFace: 'TOP',
      targetSeals: ['star', 'drop', 'leaf', 'flame', 'crystal', 'moon'],
      orderedCollection: true,
      hideTargetIdentity: false,
      prompt: 'Altı mührü sırayla topla.',
      minRotationsRange: [5, 12],
      extraRotationAllowance: 1,
      activeEdgeCount: 8,
      closedEdges: [],
      deadEndDensity: 0.85,
      loopProbability: 0.15,
      requireDirectFirstMissionEdge: false,
      questionSchedule: ['DOUBLE_TURN']
    },
    {
      id: 'zor-s',
      difficulty: 'zor',
      index: 5,
      title: 'Planla ve Çalıştır',
      isSurprise: true,
      surpriseTheme: 'Planla ve Çalıştır',
      missionType: 'ORDERED_SEALS',
      gridSize: 9,
      startFace: 'TOP',
      targetSeals: ['star', 'drop', 'leaf'],
      orderedCollection: true,
      hideTargetIdentity: false,
      prompt: 'Sürpriz bölüm (Faz 5)',
      minRotationsRange: [4, 8],
      extraRotationAllowance: 1,
      activeEdgeCount: 8,
      closedEdges: [],
      deadEndDensity: 0.85,
      loopProbability: 0.15,
      requireDirectFirstMissionEdge: false,
      questionSchedule: []
    }
  ]
};

export function getNormalLevels(difficulty: DifficultyLevel): LevelDefinition[] {
  return LEVEL_DEFINITIONS[difficulty].filter((lvl) => !lvl.isSurprise);
}

export function getAllLevelDefinitions(): LevelDefinition[] {
  const out: LevelDefinition[] = [];
  for (const d of ['kolay', 'orta', 'zor'] as const) {
    for (const lvl of LEVEL_DEFINITIONS[d]) out.push(lvl);
  }
  return out;
}
