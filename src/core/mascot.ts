import type { GameId } from './game_types';

export type MascotColor = 'yesil' | 'sari' | 'mor' | 'turuncu' | 'mavi' | 'pembe';

export type MascotEmotion =
  | '01_bekleyen'
  | '02_sikilan'
  | '03_dusunen'
  | '04_heyecanlanan'
  | '05_mutlu'
  | '06_gulen'
  | '07_sasirmis'
  | '08_bayilmis';

export const GAME_MASCOT_COLOR: Record<GameId, MascotColor> = {
  1: 'yesil',
  2: 'sari',
  3: 'mor',
  4: 'turuncu',
  5: 'mavi',
  6: 'pembe'
};

export function getMascotSrc(gameId: GameId, emotion: MascotEmotion): string {
  const color = GAME_MASCOT_COLOR[gameId];
  return `./assets/${color}/bukalemun_${color}_${emotion}.webp`;
}

const preloadedUrls = new Set<string>();

export function preloadMascotSprites(gameIds: readonly GameId[], emotions: readonly MascotEmotion[]): void {
  if (typeof Image === 'undefined') return;
  for (const id of gameIds) {
    for (const emotion of emotions) {
      const url = getMascotSrc(id, emotion);
      if (preloadedUrls.has(url)) continue;
      preloadedUrls.add(url);
      const img = new Image();
      img.src = url;
    }
  }
}
