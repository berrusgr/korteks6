import { OPPOSITE_FACE_MAP, SEAL_FACE_MAP, SEAL_LABELS_TR } from './difficulty_config';
import type { Dir, FaceId, LevelDefinition, SealId } from './types';

export interface HintContext {
  level: LevelDefinition;
  currentFace: FaceId;
  nextTargetSeal: SealId | null;
  remainingMinRotations: number;
  turnsLeft: number;
  hintIndex: number;
  atClosedEdgeNearby: boolean;
  onPortalCell: boolean;
  /** Optional first rotation direction suggested by exact solver (used only on Tier 3 hint!) */
  firstRotateDir?: Dir | null;
}

const DIR_LABEL_TR: Record<Dir, string> = {
  UP: 'yukarı',
  DOWN: 'aşağı',
  LEFT: 'sol',
  RIGHT: 'sağ'
};

/**
 * Progressive 3-tier Buk hint generator:
 * - Tier 1 (hintIndex === 0): general thinking prompt (NEVER leaks target name in OPPOSITE_FACE!).
 * - Tier 2 (hintIndex === 1): face adjacency / opposite relationship clue.
 * - Tier 3 (hintIndex >= 2): concrete exit edge hint without solving the entire puzzle.
 * - Never consumes rotation turns.
 */
export function buildBukHint(ctx: HintContext): string {
  const {
    level,
    currentFace,
    nextTargetSeal,
    remainingMinRotations,
    turnsLeft,
    hintIndex,
    atClosedEdgeNearby,
    onPortalCell,
    firstRotateDir
  } = ctx;

  // OPPOSITE_FACE pedagogical secrecy on Tier 1 hint!
  if (level.missionType === 'OPPOSITE_FACE' && hintIndex === 0) {
    return 'Karşılıklı yüzleri düşün! Başlangıçtaki yüzün tam zıddında hangi yüz kalıyor?';
  }
  if (level.missionType === 'OPPOSITE_FACE' && hintIndex === 1 && level.referenceSeal) {
    const refLabel = SEAL_LABELS_TR[level.referenceSeal];
    return `${refLabel} yüzü üstteyken tam altındaki yüz hedefindir. Küpü inceleyerek yönünü bulabilirsin.`;
  }

  if (!nextTargetSeal) {
    return 'Harika gidiyorsun! Hedef mühre doğru yürümeye devam et.';
  }

  const targetFace = SEAL_FACE_MAP[nextTargetSeal];
  const targetLabel = SEAL_LABELS_TR[nextTargetSeal];

  if (targetFace === currentFace) {
    return `${targetLabel} mührü şu anda bulunduğun yüzde! Dönmeden taş yolları takip et.`;
  }

  if (remainingMinRotations === 1 && turnsLeft <= 1) {
    return 'Dikkat! Kalan dönüş hakkını tam doğru geçitte kullanmalısın.';
  }

  // Tier 1: General guiding nudge
  if (hintIndex === 0) {
    if (level.orderedCollection) {
      return `Önce sıradaki ${targetLabel} mührüne odaklan; şu anda bulunduğun yüzde değil.`;
    }
    return 'Hedef şu anda bulunduğun yüzde değil. En az dönüşle ulaşabileceğin yolu düşün.';
  }

  // Tier 2: Relationship clue (opposite vs adjacent, closed edges)
  if (hintIndex === 1) {
    if (atClosedEdgeNearby) {
      return 'Bu kenar kapalı görünüyor. Açık başka bir geçit üzerinden dolaşmayı dene.';
    }
    if (OPPOSITE_FACE_MAP[currentFace] === targetFace) {
      return 'Hedefin bulunduğu yüz, bulunduğun yüzün tam karşısında. En az 2 dönüş planla.';
    }
    return `Hedefin bulunduğu yüz bu yüze komşu. ${onPortalCell ? 'Bu geçidin nereye açıldığını tahmin et.' : 'Açık geçitlere göz at.'}`;
  }

  // Tier 3: Concrete direction clue (still lets the student find the path!)
  if (firstRotateDir) {
    return `Bu yüzde ${DIR_LABEL_TR[firstRotateDir]} taraftaki geçidi inceleyebilirsin.`;
  }
  return 'Küpü İncele ile açık geçitleri karşılaştırıp en kısa yüz dönüşünü seç.';
}
