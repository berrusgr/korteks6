import type { GameDefinition, GameId } from '../core/game_types';

export const OYUNLAR: readonly GameDefinition[] = [
  {
    id: 1,
    slug: 'oyun_1',
    title: 'YANSIMA',
    shortDescription: 'Işığa yön ver, aynaları çevir ve elmasları aydınlat.',
    rules: [
      'Aynalara ve ışık bölücülere dokunarak yönlerini 90° çevir.',
      'Işını engellerden geçirip tüm hedef elmasları kendi renginde aydınlat.',
      'En az hamleyle çözerek 3 yıldız kazan; dilersen ∞ Rastgele ile sonsuz bölüm üret!'
    ],
    color: '#5EE08A',
    colorDark: '#1E8E49',
    colorSoft: '#B9FBC8',
    iconSvg: `<svg viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <path d="M20 18 C16 9, 5 7, 6 16 C6.5 21, 13 22, 18 21 C12 23, 8 28, 12 32 C16 35, 19.5 29, 20 25 Z" fill="#5EE08A" stroke="#0F172A" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M20 18 C24 9, 35 7, 34 16 C33.5 21, 27 22, 22 21 C28 23, 32 28, 28 32 C24 35, 20.5 29, 20 25 Z" fill="#5EE08A" stroke="#0F172A" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M20 13 V29" stroke="#0F172A" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M20 13 C18 9, 16 8, 15 8.5 M20 13 C22 9, 24 8, 25 8.5" stroke="#0F172A" stroke-width="2" stroke-linecap="round"/>
    </svg>`,
    supportsDifficulty: true,
    load: () => import('../games/oyun_1/index')
  },
  {
    id: 2,
    slug: 'oyun_2',
    title: 'SON SANİYE',
    shortDescription: 'Zamanla yarışarak en doğru kararı ver.',
    rules: [
      'SON SANİYE için ayrılmış bağımsız oyun modülüdür.',
      'Oyun kuralları ve seviyeleri yakında eklenecektir.'
    ],
    color: '#FCD31D',
    colorDark: '#B88700',
    colorSoft: '#FEF0A3',
    iconSvg: `<svg viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <rect x="16" y="4" width="8" height="3.5" rx="1.5" fill="#FCD31D" stroke="#0F172A" stroke-width="2.2"/>
      <path d="M20 7.5 V10" stroke="#0F172A" stroke-width="2.4"/>
      <path d="M29 12 L32 9" stroke="#0F172A" stroke-width="2.6" stroke-linecap="round"/>
      <circle cx="20" cy="22" r="12.5" fill="#FCD31D" stroke="#0F172A" stroke-width="2.5"/>
      <path d="M20 13 V15 M20 29 V31 M11 22 H13 M27 22 H29" stroke="#0F172A" stroke-width="2" stroke-linecap="round"/>
      <path d="M20 22 L26 17" stroke="#0F172A" stroke-width="2.6" stroke-linecap="round"/>
      <circle cx="20" cy="22" r="2" fill="#0F172A"/>
    </svg>`,
    supportsDifficulty: true,
    load: () => import('../games/oyun_2/index')
  },
  {
    id: 3,
    slug: 'oyun_3',
    title: 'EKSEN',
    shortDescription: 'Denge, yön ve odaklanma becerini geliştir.',
    rules: [
      'EKSEN için ayrılmış bağımsız oyun modülüdür.',
      'Oyun kuralları ve seviyeleri yakında eklenecektir.'
    ],
    color: '#C59AE8',
    colorDark: '#7A42AC',
    colorSoft: '#E9D6FA',
    iconSvg: `<svg viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <polygon points="12,8 28,8 35,20 28,32 12,32 5,20" fill="#D5B3F0" stroke="#0F172A" stroke-width="2.4" stroke-linejoin="round"/>
      <polygon points="15,13 25,13 29.5,20 25,27 15,27 10.5,20" fill="#B580E0" stroke="#0F172A" stroke-width="2.2" stroke-linejoin="round"/>
      <polygon points="17.8,17.2 22.2,17.2 24.2,20 22.2,22.8 17.8,22.8 15.8,20" fill="#0F172A"/>
    </svg>`,
    supportsDifficulty: true,
    load: () => import('../games/oyun_3/index')
  },
  {
    id: 4,
    slug: 'oyun_4',
    title: 'OBLIVION',
    shortDescription: 'Parçaları hatırla ve kaybolmadan birleştir.',
    rules: [
      'OBLIVION için ayrılmış bağımsız oyun modülüdür.',
      'Oyun kuralları ve seviyeleri yakında eklenecektir.'
    ],
    color: '#F96D1F',
    colorDark: '#C44505',
    colorSoft: '#FFD1B5',
    iconSvg: `<svg viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <polygon points="7,14 23,10 20,20 5,23" fill="#F96D1F" stroke="#0F172A" stroke-width="2.3" stroke-linejoin="round"/>
      <polygon points="27,12 35,10 31,18 25,17" fill="#F96D1F" stroke="#0F172A" stroke-width="2.3" stroke-linejoin="round"/>
      <polygon points="23,22 35,24 27,32" fill="#F96D1F" stroke="#0F172A" stroke-width="2.3" stroke-linejoin="round"/>
      <polygon points="14,25 20,25 18,32 12,30" fill="#F96D1F" stroke="#0F172A" stroke-width="2.3" stroke-linejoin="round"/>
    </svg>`,
    supportsDifficulty: true,
    load: () => import('../games/oyun_4/index')
  },
  {
    id: 5,
    slug: 'oyun_5',
    title: 'KÜP',
    shortDescription: 'Üç boyutlu dönen labirentte yönünü bul ve mühürleri topla.',
    rules: [
      'Kolay, Orta veya Zor seviyeyi seçerek 3D dönen labirente başla.',
      'Yön tuşları, WASD veya krem taşlara dokunarak yürü; geçitte okla küpü döndür.',
      'Mühürleri göreve göre topla, küpü incele ve zihinsel döndürme sorularını yanıtla.'
    ],
    color: '#5A9BF5',
    colorDark: '#235EC2',
    colorSoft: '#C5DEFE',
    iconSvg: `<svg viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <polygon points="20,6 33,13 20,20 7,13" fill="#9BC4FA" stroke="#0F172A" stroke-width="2.4" stroke-linejoin="round"/>
      <polygon points="7,13 20,20 20,34 7,27" fill="#5A9BF5" stroke="#0F172A" stroke-width="2.4" stroke-linejoin="round"/>
      <polygon points="33,13 20,20 20,34 33,27" fill="#3B7CE0" stroke="#0F172A" stroke-width="2.4" stroke-linejoin="round"/>
    </svg>`,
    supportsDifficulty: true,
    load: () => import('../games/oyun_5/index')
  },
  {
    id: 6,
    slug: 'oyun_6',
    title: 'NÖRON',
    shortDescription: 'Bağlantıları kur ve zihinsel ağı tamamla.',
    rules: [
      'NÖRON için ayrılmış bağımsız oyun modülüdür.',
      'Oyun kuralları ve seviyeleri yakında eklenecektir.'
    ],
    color: '#F67E8A',
    colorDark: '#C53E4F',
    colorSoft: '#FFD1D7',
    iconSvg: `<svg viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <path d="M16 16 L8 10 M11 12 L6 14 M15 21 L5 22 M17 25 L9 31 M12 29 L13 34 M23 15 L31 9 M27 12 L28 6 M25 22 L35 20 M31 21 L34 25 M23 26 L30 33" stroke="#0F172A" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M20 13 C24 13, 27 17, 26 21 C25 25, 22 27, 19 27 C15 27, 13 23, 14 19 C15 15, 17 13, 20 13 Z" fill="#F67E8A" stroke="#0F172A" stroke-width="2.3"/>
      <circle cx="20" cy="20" r="2.6" fill="#0F172A"/>
    </svg>`,
    supportsDifficulty: true,
    load: () => import('../games/oyun_6/index')
  }
];

export function getOyunById(id: GameId): GameDefinition | undefined {
  return OYUNLAR.find((oyun) => oyun.id === id);
}
