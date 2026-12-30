export type FeedbackEvent =
  | 'GAME_START'
  | 'FIRST_STEP'
  | 'PORTAL_READY'
  | 'SEAL_COLLECT'
  | 'WRONG_ORDER'
  | 'DEAD_END'
  | 'LAST_TURN'
  | 'NO_TURNS'
  | 'QUIZ_CORRECT'
  | 'QUIZ_WRONG'
  | 'INVISIBLE_PATH_TIP'
  | 'PLAN_AND_RUN_TIP'
  | 'VICTORY'
  | 'FAIL'
  | 'IDLE_NUDGE';

const POOLS: Record<FeedbackEvent, readonly string[]> = {
  GAME_START: [
    'Küpü incele ve ilk adımını planla.',
    'Önce hedef mührün hangi yüzde olduğunu düşün.',
    'Yolunu seçmeye hazır mısın?'
  ],
  FIRST_STEP: [
    'Harika, yola çıktın!',
    'Şimdi geçitleri inceleyebilirsin.'
  ],
  PORTAL_READY: [
    'Bu geçit seni hangi yüze götürecek?',
    'Dönmeden önce yeni yönünü düşün.'
  ],
  SEAL_COLLECT: [
    'Bir mühür tamamlandı!',
    'Harika! Şimdi sıradaki mührü bul.',
    'Doğru yoldasın!'
  ],
  WRONG_ORDER: [
    'Bu mührün sırası henüz gelmedi.',
    'Önce listedeki diğer mührü bulmalısın.',
    'Toplama sırasını yeniden incele.'
  ],
  DEAD_END: [
    'Bu yol burada bitiyor. Başka bir yol deneyebilirsin.',
    'Son yol ayrımına dönüp tekrar düşün.'
  ],
  LAST_TURN: [
    'Son dönüşün kaldı. Yönünü dikkatlice seç.',
    'Hedefe ulaşmak için hangi yüzü seçmelisin?'
  ],
  NO_TURNS: [
    'Bu rota için daha fazla dönüş gerekiyor. Başka bir yol deneyelim.'
  ],
  QUIZ_CORRECT: [
    'Yüzlerin konumlarını doğru hatırladın!',
    'Küpün dönüşünü doğru tahmin ettin.'
  ],
  QUIZ_WRONG: [
    'Karşılıklı yüzlerin ilişkisini yeniden düşün.',
    'Küp döndüğünde yüzler birlikte hareket eder.'
  ],
  INVISIBLE_PATH_TIP: [
    'Son gördüğün yol ayrımını hatırla.',
    'İlerlerken yönündeki değişikliklere dikkat et.'
  ],
  PLAN_AND_RUN_TIP: [
    'Komutlarını sırayla incele.',
    'Hatanın başladığı adıma dön.',
    'Daha kısa bir komut dizisi oluşturabilir misin?'
  ],
  VICTORY: [
    'Harika bir çözüm buldun!',
    'Bütün mühürleri başarıyla topladın.',
    'Planını tamamladın!'
  ],
  FAIL: [
    'Bu sefer farklı bir yol deneyelim!',
    'Çözüme çok yaklaştın. Yeni bir rota planla.'
  ],
  IDLE_NUDGE: [
    'İstersen benden bir ipucu alabilirsin.'
  ]
};

/** Non-repeating pedagogical message selector so Buk never repeats the exact same phrase back-to-back */
export class PedagogicalFeedbackEngine {
  private lastIndexByEvent = new Map<FeedbackEvent, number>();

  public pick(event: FeedbackEvent): string {
    const pool = POOLS[event];
    if (pool.length === 1) return pool[0];
    const prev = this.lastIndexByEvent.get(event) ?? -1;
    const nextIdx = (prev + 1) % pool.length;
    this.lastIndexByEvent.set(event, nextIdx);
    return pool[nextIdx];
  }

  public reset(): void {
    this.lastIndexByEvent.clear();
  }
}

/**
 * Normal-level 3-star evaluation (never blocks progression; inspection NEVER counts as a hint!):
 * - 3★: completed at exact minimumRotations with 0 hints used
 * - 2★: completed within minimumRotations + 1
 * - 1★: completed
 */
export function computeLevelStars(
  usedRotations: number,
  minimumRotations: number,
  hintsUsed: number
): 1 | 2 | 3 {
  if (usedRotations <= minimumRotations && hintsUsed === 0) return 3;
  if (usedRotations <= minimumRotations + 1) return 2;
  return 1;
}
