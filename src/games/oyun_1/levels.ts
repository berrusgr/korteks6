import type { Difficulty } from '../../core/game_types';
import type { LevelDef } from './types';

export const LEVELS_BY_DIFFICULTY: Record<Difficulty, LevelDef[]> = {
  kolay: [
    {
      id: 'k1',
      title: 'Doğru Yolu Seç',
      size: 5,
      parMoves: 2,
      hint: 'Bazı aynalar zaten doğru yönde! Işığı kayalara çarptırmadan elmasa ulaştır.',
      cells: [
        // Cozum: (2,0) E -> (2,2) '/' -> N -> (0,2) '/' (dogru!) -> E -> (0,4) '\' -> S -> (3,4) crystal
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
    },
    {
      id: 'k2',
      title: 'Engel Tuzağı',
      size: 5,
      parMoves: 3,
      hint: 'Taş ve sandıklar yolu keser. Hangi aynaya dokunmayacağını da planla!',
      cells: [
        // Cozum: (4,0) E -> (4,2) '/' (dogru!) -> N -> (1,2) '/' -> E -> (1,4) '\' -> S -> (4,4) '/' -> W -> (4,3) crystal
        { r: 4, c: 0, kind: 'source', dir: 'E', color: 3 },
        { r: 4, c: 2, kind: 'mirror', orientation: '/' },
        { r: 1, c: 2, kind: 'mirror', orientation: '\\' },
        { r: 1, c: 0, kind: 'mirror', orientation: '/' },
        { r: 1, c: 4, kind: 'mirror', orientation: '/' },
        { r: 4, c: 4, kind: 'mirror', orientation: '\\' },
        { r: 4, c: 3, kind: 'crystal', color: 3 },
        { r: 3, c: 0, kind: 'block' },
        { r: 0, c: 4, kind: 'block' },
        { r: 2, c: 3, kind: 'block' }
      ]
    },
    {
      id: 'k3',
      title: 'Kilitli Kavşak',
      size: 6,
      parMoves: 2,
      hint: 'Kilitli aynalar dönmez; tuzak aynalara dikkat edip doğru yolu seç!',
      cells: [
        // Cozum: (3,0) E -> (3,2) '/' -> N -> (1,2) '/' (fixed!) -> E -> (1,5) '\' -> S -> (4,5) '/' (dogru!) -> W -> (4,3) crystal
        { r: 3, c: 0, kind: 'source', dir: 'E', color: 3 },
        { r: 3, c: 2, kind: 'mirror', orientation: '\\' },
        { r: 5, c: 2, kind: 'mirror', orientation: '\\' },
        { r: 1, c: 2, kind: 'mirror', orientation: '/', fixed: true },
        { r: 1, c: 5, kind: 'mirror', orientation: '/' },
        { r: 4, c: 5, kind: 'mirror', orientation: '/' },
        { r: 4, c: 3, kind: 'crystal', color: 3 },
        { r: 5, c: 4, kind: 'block' },
        { r: 0, c: 5, kind: 'block' },
        { r: 3, c: 4, kind: 'block' },
        { r: 2, c: 3, kind: 'block' }
      ]
    },
    {
      id: 'k4',
      title: 'İkiz Yol',
      size: 6,
      parMoves: 2,
      hint: 'Işık bölücüyü çevirerek iki elması aynı anda yak; yanlış dal kayaya çarpar!',
      cells: [
        // Cozum: (3,0) E -> (3,2) splitter '/' -> (E -> (3,5) crystal) AND (N -> (1,2) '/' (dogru!) -> E -> (1,4) '\' -> S -> (2,4) crystal)
        { r: 3, c: 0, kind: 'source', dir: 'E', color: 3 },
        { r: 3, c: 2, kind: 'splitter', orientation: '\\' },
        { r: 5, c: 2, kind: 'mirror', orientation: '\\' },
        { r: 1, c: 2, kind: 'mirror', orientation: '/' },
        { r: 1, c: 4, kind: 'mirror', orientation: '/' },
        { r: 1, c: 0, kind: 'mirror', orientation: '\\' },
        { r: 3, c: 5, kind: 'crystal', color: 3 },
        { r: 2, c: 4, kind: 'crystal', color: 3 },
        { r: 5, c: 4, kind: 'block' },
        { r: 0, c: 4, kind: 'block' },
        { r: 0, c: 0, kind: 'block' }
      ]
    }
  ],

  orta: [
    {
      id: 'o1',
      title: 'Çift Yönlü Kavşak',
      size: 6,
      parMoves: 3,
      hint: 'Önce engellere çarpan ışınları incele, sonra sadece gerekli aynaları çevir!',
      cells: [
        // Cozum: (0,2) S -> (2,2) splitter '\' -> (S -> (5,2) '\' (dogru!) -> E -> (5,4) '/' -> N -> (4,4) crystal) AND (E -> (2,5) '\' -> S -> (4,5) crystal)
        { r: 0, c: 2, kind: 'source', dir: 'S', color: 3 },
        { r: 2, c: 2, kind: 'splitter', orientation: '/' },
        { r: 2, c: 0, kind: 'mirror', orientation: '/' },
        { r: 5, c: 2, kind: 'mirror', orientation: '\\' },
        { r: 5, c: 4, kind: 'mirror', orientation: '\\' },
        { r: 2, c: 5, kind: 'mirror', orientation: '/' },
        { r: 4, c: 4, kind: 'crystal', color: 3 },
        { r: 4, c: 5, kind: 'crystal', color: 3 },
        { r: 4, c: 0, kind: 'block' },
        { r: 5, c: 0, kind: 'block' },
        { r: 0, c: 5, kind: 'block' },
        { r: 3, c: 3, kind: 'block' }
      ]
    },
    {
      id: 'o2',
      title: 'Kırılgan Geçit',
      size: 7,
      parMoves: 2,
      hint: 'Kırılgan ayna yalnızca 1 kez döner! Doğru duran aynalara dokunma.',
      cells: [
        // Cozum: (5,0) E -> (5,3) '/' (fragile) -> N -> (1,3) '/' (dogru!) -> E -> (1,6) '\' -> S -> (5,6) crystal
        { r: 5, c: 0, kind: 'source', dir: 'E', color: 3 },
        { r: 5, c: 3, kind: 'mirror', orientation: '\\', fragile: true },
        { r: 1, c: 3, kind: 'mirror', orientation: '/' },
        { r: 1, c: 6, kind: 'mirror', orientation: '/' },
        { r: 1, c: 1, kind: 'mirror', orientation: '\\' },
        { r: 3, c: 5, kind: 'mirror', orientation: '/' },
        { r: 5, c: 6, kind: 'crystal', color: 3 },
        { r: 6, c: 3, kind: 'block' },
        { r: 0, c: 6, kind: 'block' },
        { r: 0, c: 1, kind: 'block' },
        { r: 5, c: 5, kind: 'block' },
        { r: 3, c: 2, kind: 'block' }
      ]
    },
    {
      id: 'o3',
      title: 'Mavi Süzgeç',
      size: 7,
      parMoves: 3,
      hint: 'Işığı önce mavi filtreden geçir, sonra mavi elmasa ulaştır!',
      cells: [
        // Cozum: (3,0) E -> (3,2) '/' -> N -> (1,2) '/' -> E -> (1,4) filter(4) -> E -> (1,6) '\' -> S -> (5,6) '/' (dogru!) -> W -> (5,5) crystal(4)
        { r: 3, c: 0, kind: 'source', dir: 'E', color: 3 },
        { r: 1, c: 4, kind: 'filter', color: 4 },
        { r: 3, c: 2, kind: 'mirror', orientation: '\\' },
        { r: 5, c: 2, kind: 'mirror', orientation: '\\' },
        { r: 1, c: 2, kind: 'mirror', orientation: '\\' },
        { r: 1, c: 6, kind: 'mirror', orientation: '/' },
        { r: 5, c: 6, kind: 'mirror', orientation: '/' },
        { r: 5, c: 5, kind: 'crystal', color: 4 },
        { r: 5, c: 4, kind: 'block' },
        { r: 1, c: 0, kind: 'block' },
        { r: 0, c: 6, kind: 'block' },
        { r: 3, c: 4, kind: 'block' }
      ]
    },
    {
      id: 'o4',
      title: 'Karanlık Labirent',
      size: 7,
      parMoves: 3,
      darkMode: true,
      hint: 'Karanlık Mod! Engelleri ve zaten doğru duran aynaları hesapla, sonra Işığı Gönder.',
      cells: [
        // Cozum: (6,1) N -> (2,1) '/' -> E -> (2,5) '\' -> S -> (5,5) '/' (dogru!) -> W -> (5,3) '\' -> N -> (3,3) crystal
        { r: 6, c: 1, kind: 'source', dir: 'N', color: 3 },
        { r: 2, c: 1, kind: 'mirror', orientation: '\\' },
        { r: 2, c: 5, kind: 'mirror', orientation: '/' },
        { r: 5, c: 5, kind: 'mirror', orientation: '/' },
        { r: 5, c: 3, kind: 'mirror', orientation: '/' },
        { r: 4, c: 4, kind: 'mirror', orientation: '\\' },
        { r: 3, c: 3, kind: 'crystal', color: 3 },
        { r: 2, c: 0, kind: 'block' },
        { r: 0, c: 5, kind: 'block' },
        { r: 6, c: 3, kind: 'block' },
        { r: 3, c: 4, kind: 'block' }
      ]
    }
  ],

  zor: [
    {
      id: 'z1',
      title: 'Sarı Sentez',
      size: 7,
      parMoves: 3,
      hint: 'Kırmızı + Yeşil = Sarı! Her aynayı çevirme; iki ışığı sarı elmasta buluştur.',
      cells: [
        // Kirmizi (1): (1,0) E -> (1,2) '\' (dogru!) -> S -> (2,2) '\' -> E -> (2,4) '\' -> S -> (3,4) crystal(3)
        // Yesil   (2): (5,0) E -> (5,4) '/' -> N -> (3,4) crystal(3)
        { r: 1, c: 0, kind: 'source', dir: 'E', color: 1 },
        { r: 5, c: 0, kind: 'source', dir: 'E', color: 2 },
        { r: 1, c: 2, kind: 'mirror', orientation: '\\' },
        { r: 2, c: 2, kind: 'mirror', orientation: '/' },
        { r: 2, c: 4, kind: 'mirror', orientation: '/' },
        { r: 5, c: 4, kind: 'mirror', orientation: '\\' },
        { r: 1, c: 5, kind: 'mirror', orientation: '\\' },
        { r: 3, c: 4, kind: 'crystal', color: 3 },
        { r: 2, c: 0, kind: 'block' },
        { r: 0, c: 4, kind: 'block' },
        { r: 6, c: 4, kind: 'block' },
        { r: 3, c: 2, kind: 'block' }
      ]
    },
    {
      id: 'z2',
      title: 'Magenta Kesişimi',
      size: 8,
      parMoves: 3,
      hint: 'Kırmızı + Mavi = Magenta! Engellerden kaçıp iki ışığı birleştir.',
      cells: [
        // Kirmizi (1): (0,1) S -> (3,1) '\' -> E -> (3,5) '\' (dogru!) -> S -> (5,5) crystal(5)
        // Mavi    (4): (7,2) N -> (6,2) '/' -> E -> (6,7) '/' (fixed!) -> N -> (5,7) '\' -> W -> (5,5) crystal(5)
        { r: 0, c: 1, kind: 'source', dir: 'S', color: 1 },
        { r: 7, c: 2, kind: 'source', dir: 'N', color: 4 },
        { r: 3, c: 1, kind: 'mirror', orientation: '/' },
        { r: 3, c: 5, kind: 'mirror', orientation: '\\' },
        { r: 1, c: 5, kind: 'mirror', orientation: '\\' },
        { r: 6, c: 2, kind: 'mirror', orientation: '\\' },
        { r: 6, c: 7, kind: 'mirror', orientation: '/', fixed: true },
        { r: 5, c: 7, kind: 'mirror', orientation: '/' },
        { r: 2, c: 3, kind: 'mirror', orientation: '/' },
        { r: 5, c: 5, kind: 'crystal', color: 5 },
        { r: 3, c: 0, kind: 'block' },
        { r: 6, c: 0, kind: 'block' },
        { r: 3, c: 7, kind: 'block' },
        { r: 1, c: 3, kind: 'block' },
        { r: 4, c: 3, kind: 'block' }
      ]
    },
    {
      id: 'z3',
      title: 'Karanlık Kırılgan',
      size: 8,
      parMoves: 3,
      darkMode: true,
      hint: 'Karanlık Mod + Kırılgan Ayna! Tuzak aynalara dokunmadan tüm yolu kafanda kur.',
      cells: [
        // Cozum: (1,0) E -> (1,4) '\' -> S -> (4,4) '\' (fragile) -> E -> (4,7) '/' -> N -> (0,7) '\' (fixed!) -> W -> (0,5) '/' (dogru!) -> S -> (3,5) crystal
        { r: 1, c: 0, kind: 'source', dir: 'E', color: 2 },
        { r: 1, c: 4, kind: 'mirror', orientation: '/' },
        { r: 4, c: 4, kind: 'mirror', orientation: '/', fragile: true },
        { r: 4, c: 7, kind: 'mirror', orientation: '\\' },
        { r: 0, c: 7, kind: 'mirror', orientation: '\\', fixed: true },
        { r: 0, c: 5, kind: 'mirror', orientation: '/' },
        { r: 2, c: 6, kind: 'mirror', orientation: '\\' },
        { r: 6, c: 1, kind: 'mirror', orientation: '/' },
        { r: 3, c: 5, kind: 'crystal', color: 2 },
        { r: 0, c: 4, kind: 'block' },
        { r: 4, c: 1, kind: 'block' },
        { r: 6, c: 7, kind: 'block' },
        { r: 2, c: 3, kind: 'block' },
        { r: 5, c: 5, kind: 'block' }
      ]
    },
    {
      id: 'z4',
      title: 'Çifte Prizma',
      size: 8,
      parMoves: 3,
      hint: 'Bölücü ve iki filtreyle Kırmızı ile Mavi elması aynı anda yak; her aynaya dokunma!',
      cells: [
        // Cozum: (4,0) E -> (4,2) splitter '/' ->
        //   1) E -> (4,4) filter(1) -> E -> (4,6) '\' (dogru!) -> S -> (6,6) crystal(1)
        //   2) N -> (1,2) '/' -> E -> (1,5) filter(4) -> E -> (1,7) '\' -> S -> (3,7) crystal(4)
        { r: 4, c: 0, kind: 'source', dir: 'E', color: 3 },
        { r: 4, c: 2, kind: 'splitter', orientation: '\\' },
        { r: 4, c: 4, kind: 'filter', color: 1 },
        { r: 1, c: 5, kind: 'filter', color: 4 },
        { r: 6, c: 2, kind: 'mirror', orientation: '\\' },
        { r: 4, c: 6, kind: 'mirror', orientation: '\\' },
        { r: 2, c: 6, kind: 'mirror', orientation: '\\' },
        { r: 1, c: 2, kind: 'mirror', orientation: '\\' },
        { r: 1, c: 7, kind: 'mirror', orientation: '/' },
        { r: 6, c: 6, kind: 'crystal', color: 1 },
        { r: 3, c: 7, kind: 'crystal', color: 4 },
        { r: 6, c: 4, kind: 'block' },
        { r: 1, c: 0, kind: 'block' },
        { r: 0, c: 7, kind: 'block' },
        { r: 2, c: 4, kind: 'block' },
        { r: 5, c: 3, kind: 'block' }
      ]
    }
  ]
};
