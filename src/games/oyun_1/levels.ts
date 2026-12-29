import type { Difficulty } from '../../core/game_types';
import type { LevelDef } from './types';

export const LEVELS_BY_DIFFICULTY: Record<Difficulty, LevelDef[]> = {
  kolay: [
    {
      id: 'k1',
      title: 'İlk Yansıma',
      size: 5,
      parMoves: 2,
      hint: 'Aynalara dokunarak yönlerini çevir ve ışığı zümrüt kristale ulaştır.',
      cells: [
        { r: 2, c: 0, kind: 'source', dir: 'E', color: 3 },
        // Yol: (2,0) E -> (2,2) '/' -> N -> (0,2) '\' -> ... wait: N on '/' goes E, E on '/' goes N!
        // (2,0) E -> (2,2) '/' -> N -> (0,2) '/' -> E -> (0,4) crystal!
        { r: 2, c: 2, kind: 'mirror', orientation: '\\' },
        { r: 0, c: 2, kind: 'mirror', orientation: '\\' },
        { r: 0, c: 3, kind: 'star' },
        { r: 0, c: 4, kind: 'crystal', color: 3 },
        { r: 2, c: 4, kind: 'block' }
      ]
    },
    {
      id: 'k2',
      title: 'Engeli Aş',
      size: 5,
      parMoves: 3,
      hint: 'Taş bloklar ışığı durdurur. Aynalarla engelin etrafından dolaş!',
      cells: [
        // Yol: (0,0) E -> (0,2) '\' -> S -> (3,2) '\' -> E -> (3,4) '/' -> N -> (1,4) crystal
        { r: 0, c: 0, kind: 'source', dir: 'E', color: 3 },
        { r: 0, c: 2, kind: 'mirror', orientation: '/' },
        { r: 3, c: 2, kind: 'mirror', orientation: '/' },
        { r: 3, c: 4, kind: 'mirror', orientation: '\\' },
        { r: 1, c: 4, kind: 'crystal', color: 3 },
        { r: 2, c: 2, kind: 'star' },
        { r: 0, c: 3, kind: 'block' },
        { r: 1, c: 1, kind: 'block' },
        { r: 2, c: 3, kind: 'block' }
      ]
    },
    {
      id: 'k3',
      title: 'Sabit Ayna',
      size: 6,
      parMoves: 3,
      hint: 'Kilitli aynalar dönmez; diğer aynaları ona göre ayarla.',
      cells: [
        // Yol: (4,0) E -> (4,2) '/' -> N -> (1,2) '/' (fixed!) -> E -> (1,5) '\' -> S -> (4,5) '/' -> W -> (4,4) crystal
        { r: 4, c: 0, kind: 'source', dir: 'E', color: 3 },
        { r: 4, c: 2, kind: 'mirror', orientation: '\\' },
        { r: 1, c: 2, kind: 'mirror', orientation: '/', fixed: true },
        { r: 1, c: 5, kind: 'mirror', orientation: '/' },
        { r: 4, c: 5, kind: 'mirror', orientation: '\\' },
        { r: 4, c: 4, kind: 'crystal', color: 3 },
        { r: 1, c: 4, kind: 'star' },
        { r: 3, c: 3, kind: 'block' },
        { r: 2, c: 4, kind: 'block' }
      ]
    },
    {
      id: 'k4',
      title: 'İkiz Kristal',
      size: 6,
      parMoves: 2,
      hint: 'Işık bölücü ışını ikiye ayırır. İki kristali aynı anda aydınlat!',
      cells: [
        // Yol: (3,0) E -> (3,2) splitter '/' -> (E -> (3,5) crystal1) AND (N -> (1,2) '/' -> E -> (1,4) '\' -> S -> (2,4) crystal2)
        { r: 3, c: 0, kind: 'source', dir: 'E', color: 3 },
        { r: 3, c: 2, kind: 'splitter', orientation: '/' },
        { r: 3, c: 5, kind: 'crystal', color: 3 },
        { r: 1, c: 2, kind: 'mirror', orientation: '\\' },
        { r: 1, c: 4, kind: 'mirror', orientation: '/' },
        { r: 2, c: 4, kind: 'crystal', color: 3 },
        { r: 3, c: 4, kind: 'star' },
        { r: 2, c: 1, kind: 'block' },
        { r: 4, c: 3, kind: 'block' }
      ]
    }
  ],

  orta: [
    {
      id: 'o1',
      title: 'Çift Yönlü Işık',
      size: 6,
      parMoves: 3,
      hint: 'Işık bölücüyü de çevirebilirsin! İki kristale birden ulaş.',
      cells: [
        // Yol: (0,2) S -> (2,2) splitter '\' -> (S -> (5,2) '\' -> E -> (5,5) crystal1) AND (E -> (2,5) '\' -> S -> (4,5) crystal2)
        { r: 0, c: 2, kind: 'source', dir: 'S', color: 3 },
        { r: 2, c: 2, kind: 'splitter', orientation: '/' },
        { r: 5, c: 2, kind: 'mirror', orientation: '/' },
        { r: 5, c: 5, kind: 'crystal', color: 3 },
        { r: 2, c: 5, kind: 'mirror', orientation: '/' },
        { r: 4, c: 5, kind: 'crystal', color: 3 },
        { r: 3, c: 2, kind: 'star' },
        { r: 3, c: 4, kind: 'block' },
        { r: 1, c: 4, kind: 'block' }
      ]
    },
    {
      id: 'o2',
      title: 'Kırılgan Ayna',
      size: 7,
      parMoves: 3,
      hint: 'Çatlak işaretli kırılgan ayna yalnızca 1 kez döner — dikkatli planla!',
      cells: [
        // Yol: (5,0) E -> (5,3) '/' (fragile!) -> N -> (1,3) '/' -> E -> (1,6) '\' -> S -> (5,6) crystal
        { r: 5, c: 0, kind: 'source', dir: 'E', color: 3 },
        { r: 5, c: 3, kind: 'mirror', orientation: '\\', fragile: true },
        { r: 1, c: 3, kind: 'mirror', orientation: '\\' },
        { r: 1, c: 6, kind: 'mirror', orientation: '/' },
        { r: 5, c: 6, kind: 'crystal', color: 3 },
        { r: 3, c: 3, kind: 'star' },
        { r: 3, c: 6, kind: 'star' },
        { r: 5, c: 5, kind: 'block' },
        { r: 2, c: 4, kind: 'block' },
        { r: 4, c: 1, kind: 'block' }
      ]
    },
    {
      id: 'o3',
      title: 'Renk Filtresi',
      size: 7,
      parMoves: 3,
      hint: 'Işığı mavi filtreden geçirerek mavi kristali aydınlat!',
      cells: [
        // Yol: (3,0) E -> (3,2) '/' -> N -> (1,2) '/' -> E -> (1,4) filter(4) -> E -> (1,6) '\' -> S -> (5,6) crystal(4)
        { r: 3, c: 0, kind: 'source', dir: 'E', color: 3 },
        { r: 3, c: 2, kind: 'mirror', orientation: '\\' },
        { r: 1, c: 2, kind: 'mirror', orientation: '\\' },
        { r: 1, c: 4, kind: 'filter', color: 4 },
        { r: 1, c: 6, kind: 'mirror', orientation: '/' },
        { r: 5, c: 6, kind: 'crystal', color: 4 },
        { r: 3, c: 6, kind: 'star' },
        { r: 3, c: 4, kind: 'block' },
        { r: 4, c: 2, kind: 'block' }
      ]
    },
    {
      id: 'o4',
      title: 'Karanlık Mod',
      size: 7,
      parMoves: 3,
      darkMode: true,
      hint: 'Işın gizli! Aynaları zihninde hesaplayıp ayarla, sonra "Işığı Gönder"e bas.',
      cells: [
        // Yol: (6,1) N -> (2,1) '/' -> E -> (2,5) '\' -> S -> (5,5) '/' -> W -> (5,3) crystal
        { r: 6, c: 1, kind: 'source', dir: 'N', color: 3 },
        { r: 2, c: 1, kind: 'mirror', orientation: '\\' },
        { r: 2, c: 5, kind: 'mirror', orientation: '/' },
        { r: 5, c: 5, kind: 'mirror', orientation: '\\' },
        { r: 5, c: 3, kind: 'crystal', color: 3 },
        { r: 2, c: 3, kind: 'star' },
        { r: 4, c: 2, kind: 'block' },
        { r: 3, c: 4, kind: 'block' }
      ]
    }
  ],

  zor: [
    {
      id: 'z1',
      title: 'Renkleri Birleştir',
      size: 7,
      parMoves: 2,
      hint: 'Kırmızı + Yeşil = Sarı! İki ışığı aynı sarı kristalde buluştur.',
      cells: [
        // Kirmizi (1): (1,0) E -> (1,3) '\' -> S -> (3,3) crystal(3)
        // Yesil   (2): (5,0) E -> (5,3) '/' -> N -> (3,3) crystal(3)
        { r: 1, c: 0, kind: 'source', dir: 'E', color: 1 },
        { r: 5, c: 0, kind: 'source', dir: 'E', color: 2 },
        { r: 1, c: 3, kind: 'mirror', orientation: '/' },
        { r: 5, c: 3, kind: 'mirror', orientation: '\\' },
        { r: 3, c: 3, kind: 'crystal', color: 3 },
        { r: 1, c: 2, kind: 'star' },
        { r: 5, c: 2, kind: 'star' },
        { r: 3, c: 1, kind: 'block' },
        { r: 3, c: 5, kind: 'block' }
      ]
    },
    {
      id: 'z2',
      title: 'Magenta Prizması',
      size: 8,
      parMoves: 4,
      hint: 'Kırmızı + Mavi = Magenta! İki farklı rengi birleştirerek kristali yak.',
      cells: [
        // Kirmizi (1): (0,1) S -> (3,1) '\' -> E -> (3,5) '\' -> S -> (5,5) crystal(5)
        // Mavi    (4): (7,1) N -> (5,1) '/' -> E -> (5,5) crystal(5) — wait: let's add one more bend on blue:
        // Mavi    (4): (7,2) N -> (6,2) '/' -> E -> (6,7) '/' -> N -> (5,7) '\' -> W -> (5,5) crystal(5)
        { r: 0, c: 1, kind: 'source', dir: 'S', color: 1 },
        { r: 3, c: 1, kind: 'mirror', orientation: '/' },
        { r: 3, c: 5, kind: 'mirror', orientation: '/' },
        { r: 7, c: 2, kind: 'source', dir: 'N', color: 4 },
        { r: 6, c: 2, kind: 'mirror', orientation: '\\' },
        { r: 6, c: 7, kind: 'mirror', orientation: '/', fixed: true },
        { r: 5, c: 7, kind: 'mirror', orientation: '/' },
        { r: 5, c: 5, kind: 'crystal', color: 5 },
        { r: 3, c: 3, kind: 'star' },
        { r: 6, c: 5, kind: 'star' },
        { r: 4, c: 4, kind: 'block' },
        { r: 2, c: 6, kind: 'block' }
      ]
    },
    {
      id: 'z3',
      title: 'Karanlık Kırılgan',
      size: 8,
      parMoves: 3,
      darkMode: true,
      hint: 'Karanlık Mod + Kırılgan Ayna! Önce tüm yolu kafanda kur, sonra Işığı Gönder.',
      cells: [
        // Yol: (1,0) E -> (1,4) '\' -> S -> (4,4) '\' (fragile) -> E -> (4,7) '/' -> N -> (0,7) '\' (fixed) -> ... wait: N on '\' goes W!
        // (0,7) '\' -> W -> (0,5) crystal
        { r: 1, c: 0, kind: 'source', dir: 'E', color: 2 },
        { r: 1, c: 4, kind: 'mirror', orientation: '/' },
        { r: 4, c: 4, kind: 'mirror', orientation: '/', fragile: true },
        { r: 4, c: 7, kind: 'mirror', orientation: '\\' },
        { r: 0, c: 7, kind: 'mirror', orientation: '\\', fixed: true },
        { r: 0, c: 5, kind: 'crystal', color: 2 },
        { r: 2, c: 4, kind: 'star' },
        { r: 2, c: 7, kind: 'star' },
        { r: 3, c: 2, kind: 'block' },
        { r: 5, c: 5, kind: 'block' },
        { r: 1, c: 6, kind: 'block' }
      ]
    },
    {
      id: 'z4',
      title: 'Büyük Düzenek',
      size: 8,
      parMoves: 4,
      hint: 'Bölücü ve renk filtreleriyle iki farklı renkteki kristali aynı anda yak!',
      cells: [
        // Yol: (4,0) E -> (4,2) splitter '/' ->
        //  1) Duz E -> (4,4) filter(1) -> E -> (4,6) '\' -> S -> (6,6) crystal(1)
        //  2) Yukari N -> (1,2) '/' -> E -> (1,5) filter(4) -> E -> (1,7) '\' -> S -> (3,7) crystal(4)
        { r: 4, c: 0, kind: 'source', dir: 'E', color: 3 },
        { r: 4, c: 2, kind: 'splitter', orientation: '\\' },
        { r: 4, c: 4, kind: 'filter', color: 1 },
        { r: 4, c: 6, kind: 'mirror', orientation: '/' },
        { r: 6, c: 6, kind: 'crystal', color: 1 },
        { r: 1, c: 2, kind: 'mirror', orientation: '\\' },
        { r: 1, c: 5, kind: 'filter', color: 4 },
        { r: 1, c: 7, kind: 'mirror', orientation: '/' },
        { r: 3, c: 7, kind: 'crystal', color: 4 },
        { r: 2, c: 2, kind: 'star' },
        { r: 5, c: 6, kind: 'star' },
        { r: 3, c: 4, kind: 'block' },
        { r: 6, c: 3, kind: 'block' }
      ]
    }
  ]
};
