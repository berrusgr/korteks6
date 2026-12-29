import './yansima.css';
import type { GameContext, GameModule } from '../../core/game_types';
import { getMascotSrc, type MascotEmotion } from '../../core/mascot';
import { generateProceduralLevel } from './generator';
import { LEVELS_BY_DIFFICULTY } from './levels';
import { cellKey, createGridFromLevel, traceBeams } from './ray_engine';
import {
  BEAM_COLOR_HEX,
  BEAM_COLOR_NAME,
  type CellState,
  type Dir,
  type LevelDef,
  type TraceResult
} from './types';

const CELL_SIZE = 100;
const INK = '#4A2C16';

// 12 disli cark SVG yolu (merkez 0,0)
function buildGearPath(outerR: number, innerR: number, teeth = 12): string {
  const pts: string[] = [];
  const step = (Math.PI * 2) / (teeth * 2);
  for (let i = 0; i < teeth * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a1 = i * step - step * 0.28;
    const a2 = i * step + step * 0.28;
    const x1 = (Math.cos(a1) * r).toFixed(1);
    const y1 = (Math.sin(a1) * r).toFixed(1);
    const x2 = (Math.cos(a2) * r).toFixed(1);
    const y2 = (Math.sin(a2) * r).toFixed(1);
    pts.push(`${i === 0 ? 'M' : 'L'} ${x1} ${y1} L ${x2} ${y2}`);
  }
  return `${pts.join(' ')} Z`;
}

const GEAR_PATH = buildGearPath(34, 26, 12);

function calcStarRating(moves: number, parMoves: number): number {
  if (moves <= parMoves) return 3;
  if (moves <= parMoves + 3) return 2;
  return 1;
}

function renderCellBackground(cell: CellState, r: number, c: number): string {
  const x = c * CELL_SIZE;
  const y = r * CELL_SIZE;
  const isAlt = (r + c) % 2 === 1;
  const interactive =
    (cell.kind === 'mirror' && !cell.fixed && !(cell.fragile && cell.used)) ||
    cell.kind === 'splitter';

  return `
    <g
      class="ys-cell-group ${interactive ? 'is-interactive' : ''}"
      transform="translate(${x}, ${y})"
      data-r="${r}"
      data-c="${c}"
      ${interactive ? `role="button" tabindex="0" aria-label="Satır ${r + 1}, Sütun ${c + 1} aynayı çevir"` : ''}
    >
      <rect class="ys-cell-bg ${isAlt ? 'is-alt' : ''}" x="0" y="0" width="100" height="100" />
    </g>
  `;
}

function renderSourcePiece(dir: Dir, colorHex: string): string {
  const rot = dir === 'E' ? 0 : dir === 'S' ? 90 : dir === 'W' ? 180 : -90;
  return `
    <g transform="translate(50, 50) rotate(${rot})">
      <!-- Yumusak isik yelpazesi -->
      <polygon points="22,-10 62,-32 62,32 22,10" fill="${colorHex}" opacity="0.28" />
      <!-- Zemin golgesi -->
      <ellipse cx="-4" cy="4" rx="34" ry="26" fill="#4A2C16" opacity="0.22" />
      <!-- Yuvarlak montaj tabani ve kulaklar -->
      <circle cx="-8" cy="0" r="24" fill="#C97E2C" stroke="${INK}" stroke-width="3.2" />
      <circle cx="-8" cy="-24" r="5" fill="#F2B44B" stroke="${INK}" stroke-width="2.6" />
      <circle cx="-8" cy="24" r="5" fill="#F2B44B" stroke="${INK}" stroke-width="2.6" />
      <!-- 3B Pirinc Silindir Govde -->
      <rect x="-32" y="-17" width="48" height="34" rx="10" fill="#E39733" stroke="${INK}" stroke-width="3.2" />
      <!-- Parlayan ic cam haznesi -->
      <rect x="-18" y="-11" width="24" height="22" rx="6" fill="${colorHex}" stroke="${INK}" stroke-width="2.4" />
      <rect x="-14" y="-8" width="16" height="7" rx="3.5" fill="#FFFFFF" opacity="0.72" />
      <!-- Arka kapak halkalari -->
      <rect x="-34" y="-12" width="10" height="24" rx="5" fill="#C97E2C" stroke="${INK}" stroke-width="2.8" />
      <!-- On namlu halkasi ve parlayan lens -->
      <rect x="12" y="-20" width="12" height="40" rx="5" fill="#F4BC54" stroke="${INK}" stroke-width="3.2" />
      <ellipse cx="26" cy="0" rx="5.5" ry="14" fill="${colorHex}" stroke="${INK}" stroke-width="2.8" />
      <ellipse cx="26" cy="0" rx="2.8" ry="8" fill="#FFFFFF" opacity="0.92" />
    </g>
  `;
}

function renderObstaclePiece(r: number, c: number): string {
  // Referans gorsellerle birebir: celik kosebentli 1-kacis noktali sandik veya fasetli yosunlu kaya
  const isCrate = (r * 3 + c) % 4 === 1;

  if (isCrate) {
    return `
      <!-- Zemin golgesi -->
      <polygon points="10,85 90,85 92,93 8,93" fill="#4A2C16" opacity="0.2" />

      <!-- Ust yuzey (arkaya dogru daralan 1-kacis noktali yamuk) -->
      <polygon points="21,9 79,9 88,36 12,36" fill="#D9964E" stroke="${INK}" stroke-width="3" stroke-linejoin="round" />
      <polygon points="26,15 74,15 79,30 21,30" fill="#C47E3A" stroke="${INK}" stroke-width="2" stroke-linejoin="round" />
      <line x1="23.5" y1="20" x2="76.5" y2="20" stroke="${INK}" stroke-width="1.5" opacity="0.42" />
      <line x1="22" y1="25" x2="78" y2="25" stroke="${INK}" stroke-width="1.5" opacity="0.42" />
      <line x1="30" y1="17.5" x2="62" y2="17.5" stroke="#EAB87D" stroke-width="1.2" opacity="0.55" />
      <line x1="34" y1="22.5" x2="70" y2="22.5" stroke="#EAB87D" stroke-width="1.2" opacity="0.45" />

      <!-- On yuzey (tabana hafifce daralan govde) -->
      <polygon points="12,36 88,36 84,88 16,88" fill="#BA7132" stroke="${INK}" stroke-width="3" stroke-linejoin="round" />
      <line x1="16" y1="39.5" x2="84" y2="39.5" stroke="#E2A55F" stroke-width="2.4" stroke-linecap="round" opacity="0.65" />
      <!-- Ic girintili tahta panel -->
      <polygon points="21,44 79,44 76,80 24,80" fill="#9E5A25" stroke="${INK}" stroke-width="2" stroke-linejoin="round" />
      <line x1="21.8" y1="53" x2="78.2" y2="53" stroke="${INK}" stroke-width="1.6" opacity="0.45" />
      <line x1="22.6" y1="62" x2="77.4" y2="62" stroke="${INK}" stroke-width="1.6" opacity="0.45" />
      <line x1="23.3" y1="71" x2="76.7" y2="71" stroke="${INK}" stroke-width="1.6" opacity="0.45" />
      <line x1="26" y1="57" x2="48" y2="57" stroke="#C8823F" stroke-width="1.2" opacity="0.45" />
      <line x1="50" y1="66" x2="72" y2="66" stroke="#C8823F" stroke-width="1.2" opacity="0.42" />

      <!-- Capraz ahsap destek citasi (sol-alttan sag-uste) -->
      <polygon points="24,74 70,44 79,44 79,51 33,80 24,80" fill="#C97F3A" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round" />
      <line x1="28" y1="76" x2="75" y2="46" stroke="#E4A868" stroke-width="1.4" opacity="0.55" />

      <!-- 6 Celik Kosebent ve Perçinler -->
      <!-- Arka-ust sol -->
      <path d="M 21 9 L 33 9 L 28 19 L 17 19 Z" fill="#949DA8" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round" />
      <circle cx="24.5" cy="14" r="1.9" fill="#475058" />
      <!-- Arka-ust sag -->
      <path d="M 79 9 L 67 9 L 72 19 L 83 19 Z" fill="#949DA8" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round" />
      <circle cx="75.5" cy="14" r="1.9" fill="#475058" />
      <!-- On-ust sol (sarilan L kosebent) -->
      <path d="M 15 26 L 26 28 L 28 38 L 21 48 L 12 46 L 12 36 Z" fill="#949DA8" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round" />
      <path d="M 12 36 L 28 38 L 21 48 L 12 46 Z" fill="#757E89" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round" />
      <circle cx="19" cy="32" r="1.8" fill="#475058" />
      <circle cx="17.5" cy="42" r="1.9" fill="#475058" />
      <!-- On-ust sag (sarilan L kosebent) -->
      <path d="M 85 26 L 74 28 L 72 38 L 79 48 L 88 46 L 88 36 Z" fill="#949DA8" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round" />
      <path d="M 88 36 L 72 38 L 79 48 L 88 46 Z" fill="#757E89" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round" />
      <circle cx="81" cy="32" r="1.8" fill="#475058" />
      <circle cx="82.5" cy="42" r="1.9" fill="#475058" />
      <!-- Alt sol -->
      <path d="M 16 88 L 15 74 L 27 88 Z" fill="#757E89" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round" />
      <circle cx="19.8" cy="83.5" r="1.8" fill="#475058" />
      <!-- Alt sag -->
      <path d="M 84 88 L 85 74 L 73 88 Z" fill="#757E89" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round" />
      <circle cx="80.2" cy="83.5" r="1.8" fill="#475058" />
    `;
  }

  // Referans gorselle birebir fasetli 2.5D poligonal yosunlu kaya
  return `
    <!-- Organik zemin golgesi -->
    <ellipse cx="51" cy="84" rx="39" ry="11" fill="#4A2C16" opacity="0.22" />

    <!-- Ana kaya govde fasetleri -->
    <g stroke-linejoin="round">
      <!-- Taban siluet dolgusu -->
      <path d="M 20 22 L 54 11 L 78 21 L 87 48 L 83 74 L 68 85 L 44 88 L 19 78 L 13 56 L 17 34 Z" fill="#838B92" />

      <!-- Ust-sag ana aydinlik yuzey -->
      <polygon points="46,14 56,11 76,22 70,40 56,46 42,38 50,28" fill="#B8BFC5" />
      <line x1="56" y1="14" x2="73" y2="23" stroke="#D4DADF" stroke-width="2.2" stroke-linecap="round" opacity="0.8" />

      <!-- Orta-sol aydinlik ust yuzey -->
      <polygon points="21,36 42,38 56,46 44,61 24,54" fill="#B0B7BD" />
      <line x1="25" y1="39" x2="41" y2="41" stroke="#CFD6DC" stroke-width="2" stroke-linecap="round" opacity="0.75" />

      <!-- Ust-sol omuz faseti -->
      <polygon points="20,22 46,14 50,28 42,38 21,36" fill="#C0C6CC" />

      <!-- Sol-on golgeli kaya yuzeyi -->
      <polygon points="17,34 21,36 24,54 44,61 44,88 19,78 13,56" fill="#838B92" />

      <!-- Orta-on derin kaya yuzeyi -->
      <polygon points="44,61 56,46 66,54 68,85 44,88" fill="#6B737A" />

      <!-- Sag-yan koyu kaya yuzeyi -->
      <polygon points="76,22 87,48 83,74 68,85 66,54 70,40" fill="#5B636A" />

      <!-- Tas catlak ve sirt cizgileri -->
      <path d="M 46 14 L 51 28 L 41 38" fill="none" stroke="#555C63" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M 44 61 L 44 86" fill="none" stroke="#4D545B" stroke-width="2.2" stroke-linecap="round" />
      <path d="M 24 54 L 30 68 L 27 79" fill="none" stroke="#555C63" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M 56 46 L 66 54 L 68 83" fill="none" stroke="#4A5158" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M 76 22 L 70 40 L 56 46" fill="none" stroke="#555C63" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />

      <!-- Hafif kaya benek dokulari -->
      <ellipse cx="36" cy="48" rx="3.2" ry="1.8" fill="#929AA1" opacity="0.7" />
      <ellipse cx="60" cy="24" rx="2.6" ry="1.5" fill="#98A0A7" opacity="0.6" />
      <ellipse cx="32" cy="64" rx="2.2" ry="1.4" fill="#6D757C" opacity="0.55" />

      <!-- Keskin dis kaya konturu -->
      <path d="M 20 22 L 54 11 L 78 21 L 87 48 L 83 74 L 68 85 L 44 88 L 19 78 L 13 56 L 17 34 Z" fill="none" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round" />
    </g>

    <!-- Ust-sol kabarık yosun kumelesi -->
    <path
      d="M 16 33 C 14 27, 17 20, 23 18 C 25 14, 31 12, 36 14 C 41 13, 44 17, 41 21 C 39 24, 35 25, 32 28 C 28 31, 22 36, 16 33 Z"
      fill="#5B9625"
      stroke="${INK}"
      stroke-width="2.2"
      stroke-linejoin="round"
    />
    <path
      d="M 19 29 C 18 24, 21 20, 25 19 C 27 16, 32 14, 36 16 C 38 17, 36 20, 32 22 C 28 24, 24 29, 19 29 Z"
      fill="#86C742"
    />
    <!-- Kucuk ayrik yosun noktasi -->
    <ellipse cx="39" cy="27" rx="3" ry="2" fill="#7AB83B" stroke="${INK}" stroke-width="1.3" />

    <!-- On-sag kabarık yosun yastigi -->
    <path
      d="M 58 63 C 54 60, 55 54, 60 52 C 62 47, 69 45, 73 48 C 78 46, 83 50, 82 56 C 85 60, 82 67, 76 69 C 72 73, 64 72, 61 68 C 58 67, 57 65, 58 63 Z"
      fill="#548E22"
      stroke="${INK}"
      stroke-width="2.2"
      stroke-linejoin="round"
    />
    <path
      d="M 60 60 C 59 56, 61 53, 64 52 C 66 49, 71 48, 74 50 C 77 49, 80 52, 79 56 C 79 59, 75 62, 70 63 C 66 64, 62 63, 60 60 Z"
      fill="#84C441"
    />
  `;
}

function renderMirrorPiece(cell: CellState): string {
  const angle = cell.orientation === '/' ? -45 : 45;
  const locked = Boolean(cell.fixed || (cell.fragile && cell.used));

  // Sabit Ayna: Tam merkezde (50,50) simetrik cift tarafli ince mavi cam ayna + kilit rozeti
  if (cell.fixed) {
    return `
      <ellipse cx="50" cy="56" rx="28" ry="12" fill="#4A2C16" opacity="0.2" />
      <g transform="translate(50, 50) rotate(${angle})">
        <rect x="-40" y="-8" width="80" height="16" rx="5" fill="#6D97B8" stroke="${INK}" stroke-width="3.2" />
        <rect x="-36" y="-4.5" width="72" height="9" rx="3" fill="#BBE6FA" stroke="${INK}" stroke-width="2.2" />
        <line x1="-26" y1="0" x2="26" y2="0" stroke="#FFFFFF" stroke-width="2.8" stroke-linecap="round" opacity="0.9" />
      </g>
      <!-- Kucuk kilit simgesi -->
      <g transform="translate(70, 10)">
        <rect x="0" y="7" width="18" height="14" rx="4" fill="#94A3B8" stroke="${INK}" stroke-width="2.5" />
        <path d="M 4 7 V 3.5 C 4 0.5, 14 0.5, 14 3.5 V 7" fill="none" stroke="${INK}" stroke-width="2.5" />
        <circle cx="9" cy="14" r="2.2" fill="${INK}" />
      </g>
    `;
  }

  // Doner & Kirilgan Ayna: 12 disli cark tabani + tam merkezde (50,50) simetrik cift yuzlu cam ayna
  const gearFill = cell.fragile ? (cell.used ? '#94A3B8' : '#E06D32') : '#D4822A';
  const gearTop = cell.fragile ? (cell.used ? '#CBD5E1' : '#F4935B') : '#F2B249';
  const glassFill = locked ? '#CBD5E1' : '#BFE9FD';

  return `
    <!-- Zemin golgesi -->
    <ellipse cx="50" cy="58" rx="34" ry="25" fill="#4A2C16" opacity="0.22" />
    <!-- 2.5D Disli Cark Tabani -->
    <g transform="translate(50, 52) scale(1, 0.88)">
      <path d="${GEAR_PATH}" fill="#8F511A" stroke="${INK}" stroke-width="3.2" transform="translate(0, 5)" />
      <path d="${GEAR_PATH}" fill="${gearFill}" stroke="${INK}" stroke-width="3.2" />
      <circle cx="0" cy="0" r="20" fill="${gearTop}" stroke="${INK}" stroke-width="2.6" />
      <circle cx="0" cy="0" r="9" fill="#B66B22" stroke="${INK}" stroke-width="2.2" />
    </g>

    <!-- Tam merkezde (50,50) 45 derece donen simetrik cift tarafli optik ayna -->
    <g class="ys-mirror-head" transform="translate(50, 50) rotate(${angle})">
      <rect x="-39" y="-9" width="78" height="18" rx="9" fill="${gearTop}" stroke="${INK}" stroke-width="3.2" />
      <rect x="-34" y="-5" width="68" height="10" rx="5" fill="${glassFill}" stroke="${INK}" stroke-width="2.2" />
      <line x1="-24" y1="0" x2="24" y2="0" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round" opacity="0.92" />
      <circle cx="0" cy="0" r="4.5" fill="${gearTop}" stroke="${INK}" stroke-width="2.2" />
    </g>

    <!-- Hover aninda gorunen beyaz donme oklari (referanstaki gibi) -->
    ${
      !locked
        ? `
          <g class="ys-rotate-hint" fill="none" stroke="#FFFFFF" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round">
            <path d="M 14 48 A 36 36 0 0 1 32 16" />
            <path d="M 24 15 L 33 16 L 30 25" />
            <path d="M 86 52 A 36 36 0 0 1 68 84" />
            <path d="M 76 85 L 67 84 L 70 75" />
          </g>
        `
        : ''
    }

    <!-- Kirilgan Ayna 1/0 Rozeti -->
    ${
      cell.fragile
        ? `
          <g transform="translate(68, 6)">
            <circle cx="12" cy="12" r="12" fill="${cell.used ? '#94A3B8' : '#F96D1F'}" stroke="${INK}" stroke-width="2.8" />
            <text x="12" y="16.5" text-anchor="middle" font-size="14" font-weight="900" fill="#FFFFFF">${cell.used ? '0' : '1'}</text>
          </g>
        `
        : ''
    }
  `;
}

function renderSplitterPiece(cell: CellState): string {
  const angle = cell.orientation === '/' ? -45 : 45;
  return `
    <!-- Zemin golgesi -->
    <rect x="18" y="24" width="64" height="62" rx="10" fill="#4A2C16" opacity="0.22" />
    <!-- 4 Kose Altin Taban Kiskaclari (referanstaki gibi) -->
    <rect x="16" y="18" width="68" height="66" rx="12" fill="#D4822A" stroke="${INK}" stroke-width="3.2" />
    <rect x="24" y="26" width="52" height="50" rx="6" fill="#9E5E1E" />
    <!-- 3B Yari Saydam Mavi Cam Prizma Kupu -->
    <rect x="22" y="12" width="56" height="58" rx="8" fill="#8CDDFB" fill-opacity="0.72" stroke="#1E5F7E" stroke-width="3" />
    <polygon points="22,12 78,12 68,26 32,26" fill="#E0F7FF" opacity="0.75" />
    <!-- Ic Yansitici Prizma Duzlemi (/ veya \) -->
    <g transform="translate(50, 42) rotate(${angle})">
      <line x1="-26" y1="0" x2="26" y2="0" stroke="#FFFFFF" stroke-width="5.5" stroke-linecap="round" />
      <line x1="-26" y1="0" x2="26" y2="0" stroke="#1E5F7E" stroke-width="2" stroke-dasharray="5 4" />
    </g>
  `;
}

function renderFilterPiece(cell: CellState): string {
  const hex = BEAM_COLOR_HEX[cell.color ?? 4];
  return `
    <ellipse cx="50" cy="76" rx="22" ry="8" fill="#4A2C16" opacity="0.22" />
    <rect x="34" y="68" width="32" height="12" rx="4" fill="#94A3B8" stroke="${INK}" stroke-width="2.8" />
    <circle cx="50" cy="44" r="27" fill="${hex}" fill-opacity="0.28" stroke="${INK}" stroke-width="3.2" />
    <circle cx="50" cy="44" r="20" fill="${hex}" fill-opacity="0.82" stroke="${INK}" stroke-width="2.5" />
    <path d="M 38 36 C 42 30, 50 29, 58 32" fill="none" stroke="#FFFFFF" stroke-width="3.5" stroke-linecap="round" opacity="0.85" />
  `;
}

function renderCrystalPiece(
  cell: CellState,
  r: number,
  c: number,
  trace: TraceResult,
  showBeams: boolean
): string {
  const k = cellKey(r, c);
  const reqColor = cell.color ?? 3;
  const reqHex = BEAM_COLOR_HEX[reqColor];
  const lit = showBeams && trace.litCrystals.has(k);
  const received = showBeams ? (trace.crystalColors.get(k) ?? 0) : 0;
  const bodyFill = lit ? reqHex : received > 0 ? BEAM_COLOR_HEX[received] : '#B4BAC4';

  return `
    <g class="${lit ? 'ys-crystal-lit' : ''}">
      <!-- Zemin golgesi -->
      <ellipse cx="50" cy="83" rx="30" ry="10" fill="#4A2C16" opacity="0.24" />
      ${
        lit
          ? `
            <!-- Yumusak isik halesi -->
            <circle cx="50" cy="42" r="44" fill="${reqHex}" opacity="0.3" />
            <!-- Enerji dalgalari -->
            <g class="ys-crystal-ripple" fill="none" stroke="${reqHex}" stroke-width="3" stroke-linecap="round">
              <path d="M 10 22 C 3 34, 3 48, 10 60" />
              <path d="M 16 28 C 11 36, 11 46, 16 54" opacity="0.7" />
              <path d="M 90 22 C 97 34, 97 48, 90 60" />
              <path d="M 84 28 C 89 36, 89 46, 84 54" opacity="0.7" />
            </g>
          `
          : `<ellipse cx="50" cy="77" rx="34" ry="13" fill="none" stroke="${reqHex}" stroke-width="3.2" stroke-dasharray="6 5" opacity="0.9" />`
      }
      <!-- 2 Katli Metalik Gri Kaide -->
      <ellipse cx="50" cy="78" rx="28" ry="10.5" fill="#8E96A4" stroke="${INK}" stroke-width="3.2" />
      <ellipse cx="50" cy="72" rx="22" ry="7.5" fill="#C4CBD6" stroke="${INK}" stroke-width="2.8" />
      <!-- Parlak Kesimli Fasetli Elmas -->
      <polygon
        points="26,14 74,14 88,33 50,73 12,33"
        fill="${bodyFill}"
        stroke="${INK}"
        stroke-width="3.2"
        stroke-linejoin="round"
      />
      <!-- Ust tac yuzey parlakligi -->
      <polygon points="26,14 74,14 66,33 34,33" fill="#FFFFFF" opacity="${lit ? '0.45' : '0.32'}" />
      <!-- Sol ust omuz pah -->
      <polygon points="26,14 34,33 12,33" fill="#FFFFFF" opacity="${lit ? '0.32' : '0.22'}" />
      <!-- Orta alt yuzey -->
      <polygon points="34,33 66,33 50,73" fill="#FFFFFF" opacity="${lit ? '0.22' : '0.14'}" />
      <!-- Sag alt golgeli yuzey -->
      <polygon points="66,33 88,33 50,73" fill="#0F172A" opacity="0.14" />
      <!-- Ic elmas kesim cizgileri -->
      <g fill="none" stroke="#FFFFFF" stroke-width="1.8" stroke-linejoin="round" opacity="${lit ? '0.82' : '0.55'}">
        <polyline points="12,33 88,33" />
        <polyline points="26,14 34,33 50,73 66,33 74,14" />
      </g>
      ${
        lit
          ? `
            <path d="M 82 4 L 84.2 10 L 90 12.2 L 84.2 14.4 L 82 20 L 79.8 14.4 L 74 12.2 L 79.8 10 Z" fill="#FFFFFF" stroke="${reqHex}" stroke-width="1.4" />
            <path d="M 18 7 L 19.8 11.5 L 24 13.3 L 19.8 15.1 L 18 19.6 L 16.2 15.1 L 12 13.3 L 16.2 11.5 Z" fill="#FFFFFF" stroke="${reqHex}" stroke-width="1.2" />
          `
          : ''
      }
    </g>
  `;
}

function renderCellPiece(
  cell: CellState,
  r: number,
  c: number,
  trace: TraceResult,
  showBeams: boolean
): string {
  if (cell.kind === 'empty') return '';

  const x = c * CELL_SIZE;
  const y = r * CELL_SIZE;
  const interactive =
    (cell.kind === 'mirror' && !cell.fixed && !(cell.fragile && cell.used)) ||
    cell.kind === 'splitter';

  let inner = '';
  switch (cell.kind) {
    case 'source':
      inner = renderSourcePiece(cell.dir ?? 'E', BEAM_COLOR_HEX[cell.color ?? 3]);
      break;
    case 'block':
      inner = renderObstaclePiece(r, c);
      break;
    case 'mirror':
      inner = renderMirrorPiece(cell);
      break;
    case 'splitter':
      inner = renderSplitterPiece(cell);
      break;
    case 'filter':
      inner = renderFilterPiece(cell);
      break;
    case 'crystal':
      inner = renderCrystalPiece(cell, r, c, trace, showBeams);
      break;
  }

  return `
    <g
      class="ys-piece-group ${interactive ? 'is-interactive' : ''}"
      transform="translate(${x}, ${y})"
      data-r="${r}"
      data-c="${c}"
    >
      ${inner}
    </g>
  `;
}

function renderBeamsOnlySvg(trace: TraceResult): string {
  return trace.segments
    .map((seg) => {
      const x1 = seg.c1 * CELL_SIZE + CELL_SIZE / 2;
      const y1 = seg.r1 * CELL_SIZE + CELL_SIZE / 2;
      const x2 = seg.c2 * CELL_SIZE + CELL_SIZE / 2;
      const y2 = seg.r2 * CELL_SIZE + CELL_SIZE / 2;
      const hex = BEAM_COLOR_HEX[seg.color] ?? '#FACC15';
      const rimColor = seg.color === 3 ? '#D97706' : hex;

      return `
        <g pointer-events="none">
          <!-- Yumusak genis isik halesi -->
          <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${hex}" stroke-width="20" stroke-linecap="round" opacity="0.28" />
          <!-- Sicak krem karelerde net okunan renkli kenar -->
          <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${rimColor}" stroke-width="10.5" stroke-linecap="round" opacity="0.92" />
          <!-- Parlak altin/renkli ic govde -->
          <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${hex}" stroke-width="7" stroke-linecap="round" />
          <!-- Sicak beyaz cekirdek -->
          <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#FFFDF2" stroke-width="3.4" stroke-linecap="round" />
          <line class="ys-beam-flow" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${rimColor}" stroke-width="2.2" stroke-linecap="round" opacity="0.55" />
        </g>
      `;
    })
    .join('');
}

function renderImpactsSvg(trace: TraceResult): string {
  return trace.impacts
    .map((imp) => {
      const cx = imp.c * CELL_SIZE + CELL_SIZE / 2;
      const cy = imp.r * CELL_SIZE + CELL_SIZE / 2;
      const hex = BEAM_COLOR_HEX[imp.color] ?? '#FACC15';

      return `
        <g pointer-events="none">
          <circle cx="${cx}" cy="${cy}" r="13" fill="${hex}" opacity="0.38" />
          <circle cx="${cx}" cy="${cy}" r="6.5" fill="${hex}" opacity="0.92" />
          <circle cx="${cx}" cy="${cy}" r="3.2" fill="#FFFFFF" />
          <line x1="${cx - 10}" y1="${cy}" x2="${cx + 10}" y2="${cy}" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" opacity="0.9" />
          <line x1="${cx}" y1="${cy - 10}" x2="${cx}" y2="${cy + 10}" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" opacity="0.9" />
        </g>
      `;
    })
    .join('');
}

type GemState = 'done' | 'current' | 'upcoming' | 'surprise';

interface GemButtonOpts {
  label: string;
  state: GemState;
  active?: boolean;
  dataAttr: string;
  ariaLabel: string;
  uid: string;
}

function renderGemButton(opts: GemButtonOpts): string {
  const { label, state, active = false, dataAttr, ariaLabel, uid } = opts;

  let bodyStops = '';
  let crownStop = '';
  let strokeColor = '#C084FC';
  let textColor = '#0F172A';
  let extraMarkup = '';

  switch (state) {
    case 'done':
      bodyStops = `
        <stop offset="0%" stop-color="#A5F3FC" />
        <stop offset="52%" stop-color="#22D3EE" />
        <stop offset="100%" stop-color="#0891B2" />
      `;
      crownStop = '#ECFEFF';
      strokeColor = '#06B6D4';
      textColor = '#0F172A';
      extraMarkup = `
        <path
          d="M 8 2 L 10.2 8.2 L 16.4 10.4 L 10.2 12.6 L 8 18.8 L 5.8 12.6 L -0.4 10.4 L 5.8 8.2 Z"
          fill="#A5F3FC"
          stroke="#06B6D4"
          stroke-width="1"
        />
      `;
      break;
    case 'current':
      bodyStops = `
        <stop offset="0%" stop-color="#E9D5FF" />
        <stop offset="48%" stop-color="#9333EA" />
        <stop offset="100%" stop-color="#6B21A8" />
      `;
      crownStop = '#F5F3FF';
      strokeColor = '#7E22CE';
      textColor = '#FFFFFF';
      break;
    case 'upcoming':
      bodyStops = `
        <stop offset="0%" stop-color="#FAF5FF" />
        <stop offset="55%" stop-color="#E9D5FF" />
        <stop offset="100%" stop-color="#C084FC" />
      `;
      crownStop = '#FFFFFF';
      strokeColor = '#C084FC';
      textColor = '#0F172A';
      break;
    case 'surprise':
      bodyStops = `
        <stop offset="0%" stop-color="#FDE68A" />
        <stop offset="35%" stop-color="#FBCFE8" />
        <stop offset="70%" stop-color="#C7D2FE" />
        <stop offset="100%" stop-color="#A7F3D0" />
      `;
      crownStop = '#FFFBEB';
      strokeColor = '#C084FC';
      textColor = '#0F172A';
      extraMarkup = `
        <line x1="60" y1="-2" x2="62" y2="-11" stroke="#FBBF24" stroke-width="3.2" stroke-linecap="round" />
        <line x1="68" y1="3" x2="74" y2="-4" stroke="#FBBF24" stroke-width="3.2" stroke-linecap="round" />
      `;
      break;
  }

  return `
    <button
      type="button"
      class="ys-gem-btn is-${state} ${active ? 'is-active-surprise' : ''}"
      ${dataAttr}
      aria-label="${ariaLabel}"
    >
      <svg class="ys-gem-svg" viewBox="0 0 76 66" aria-hidden="true">
        <defs>
          <linearGradient id="ysGemGrad-${uid}" x1="15%" y1="5%" x2="85%" y2="95%">
            ${bodyStops}
          </linearGradient>
        </defs>
        ${extraMarkup}
        <!-- Ana elmas silueti -->
        <polygon
          points="19,10 57,10 71,26 38,61 5,26"
          fill="url(#ysGemGrad-${uid})"
          stroke="${strokeColor}"
          stroke-width="2.6"
          stroke-linejoin="round"
        />
        <!-- Ust faset (parlak tac yuzeyi) -->
        <polygon
          points="19,10 57,10 51,26 25,26"
          fill="${crownStop}"
          opacity="${state === 'current' ? '0.32' : '0.62'}"
        />
        <!-- Sol ust tac pah -->
        <polygon
          points="19,10 25,26 5,26"
          fill="#FFFFFF"
          opacity="${state === 'current' ? '0.22' : '0.45'}"
        />
        <!-- Alt orta faset -->
        <polygon
          points="25,26 51,26 38,61"
          fill="#FFFFFF"
          opacity="${state === 'current' ? '0.16' : '0.28'}"
        />
        <!-- Ic kristal kesim cizgileri -->
        <g fill="none" stroke="#FFFFFF" stroke-width="1.5" stroke-linejoin="round" opacity="${state === 'current' ? '0.58' : '0.82'}">
          <polyline points="5,26 71,26" />
          <polyline points="19,10 25,26 38,61 51,26 57,10" />
        </g>
        <!-- Sayi veya ? etiketi -->
        <text
          x="38"
          y="39"
          text-anchor="middle"
          font-size="${label === '?' ? '26' : '24'}"
          font-weight="900"
          fill="${textColor}"
        >${label}</text>
      </svg>
    </button>
  `;
}

function renderGemConnector(): string {
  return `
    <svg class="ys-gem-link" viewBox="0 0 36 22" aria-hidden="true">
      <path d="M 0 8 L 18 16 L 36 8" fill="none" stroke="#C084FC" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" opacity="0.55" />
      <path d="M 0 8 L 18 16 L 36 8" fill="none" stroke="#FFFFFF" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />
    </svg>
  `;
}

function renderHudCrystal(lit: boolean, colorHex: string, uid: string): string {
  const glowStyle = lit ? `filter: drop-shadow(0 0 7px ${colorHex});` : '';

  if (!lit) {
    return `
      <svg class="ys-hud-crystal" viewBox="0 0 48 44" aria-hidden="true">
        <polygon points="12,5 36,5 44,17 24,40 4,17" fill="#DDECF6" stroke="#7F9BB3" stroke-width="3" stroke-linejoin="round" />
        <polygon points="12,5 36,5 32,17 16,17" fill="#F2F8FC" />
        <polygon points="12,5 16,17 4,17" fill="#FFFFFF" opacity="0.7" />
        <polygon points="16,17 32,17 24,40" fill="#F2F8FC" opacity="0.65" />
        <polygon points="32,17 44,17 24,40" fill="#C5DDEC" opacity="0.85" />
        <g fill="none" stroke="#A9C3D8" stroke-width="1.4" stroke-linejoin="round">
          <polyline points="4,17 44,17" />
          <polyline points="12,5 16,17 24,40 32,17 36,5" />
        </g>
      </svg>
    `;
  }

  return `
    <svg class="ys-hud-crystal is-lit" viewBox="0 0 48 44" style="${glowStyle}" aria-hidden="true">
      <defs>
        <linearGradient id="ysHudCryst-${uid}" x1="15%" y1="5%" x2="85%" y2="95%">
          <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.85" />
          <stop offset="42%" stop-color="${colorHex}" />
          <stop offset="100%" stop-color="${colorHex}" />
        </linearGradient>
      </defs>
      <polygon points="12,5 36,5 44,17 24,40 4,17" fill="url(#ysHudCryst-${uid})" stroke="#0F172A" stroke-width="2.6" stroke-linejoin="round" />
      <polygon points="12,5 36,5 32,17 16,17" fill="#FFFFFF" opacity="0.52" />
      <polygon points="12,5 16,17 4,17" fill="#FFFFFF" opacity="0.34" />
      <polygon points="16,17 32,17 24,40" fill="#FFFFFF" opacity="0.2" />
      <g fill="none" stroke="#FFFFFF" stroke-width="1.4" stroke-linejoin="round" opacity="0.72">
        <polyline points="4,17 44,17" />
        <polyline points="12,5 16,17 24,40 32,17 36,5" />
      </g>
      <path d="M 40 2 L 41.5 6 L 45.5 7.5 L 41.5 9 L 40 13 L 38.5 9 L 34.5 7.5 L 38.5 6 Z" fill="#FFFFFF" stroke="${colorHex}" stroke-width="0.9" />
    </svg>
  `;
}

const oyun1: GameModule = {
  mount(container: HTMLElement, context: GameContext): void {
    const curatedLevels = LEVELS_BY_DIFFICULTY[context.difficulty];
    let currentIndex = 0;
    let proceduralCounter = 0;
    let isSurpriseLevel = false;
    let currentLevel: LevelDef = curatedLevels[0];
    let grid: CellState[][] = createGridFromLevel(currentLevel);
    let moves = 0;
    let darkRevealed = false;
    let levelSolved = false;
    let levelFailed = false;
    let completedCount = 0;
    let totalEarnedStars = 0;
    const completedIds = new Set<string>();

    let mascotEmotion: MascotEmotion = '03_dusunen';
    let mascotMessage = currentLevel.hint;
    let lastTypedMessage = '';
    let typingTimerId: number | null = null;

    const root = document.createElement('div');
    root.className = 'yansima-root';
    container.replaceChildren(root);

    const stopTyping = (): void => {
      if (typingTimerId !== null) {
        window.clearInterval(typingTimerId);
        typingTimerId = null;
      }
    };

    const runTypingBubble = (text: string): void => {
      const bubbleEl = root.querySelector<HTMLElement>('[data-mascot-bubble]');
      if (!bubbleEl) return;

      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reducedMotion || text === lastTypedMessage) {
        stopTyping();
        bubbleEl.textContent = text;
        bubbleEl.classList.remove('is-typing');
        lastTypedMessage = text;
        return;
      }

      stopTyping();
      lastTypedMessage = text;
      bubbleEl.textContent = '';
      bubbleEl.classList.add('is-typing');

      let idx = 0;
      typingTimerId = window.setInterval(() => {
        idx += 1;
        bubbleEl.textContent = text.slice(0, idx);
        if (idx >= text.length) {
          stopTyping();
          bubbleEl.classList.remove('is-typing');
        }
      }, 24);
    };

    const loadLevel = (level: LevelDef): void => {
      currentLevel = level;
      grid = createGridFromLevel(level);
      moves = 0;
      darkRevealed = !level.darkMode;
      levelSolved = false;
      levelFailed = false;
      lastTypedMessage = '';
      mascotEmotion = '03_dusunen';
      mascotMessage = level.hint;
      render();
    };

    const handleRotateAt = (r: number, c: number): void => {
      if (levelSolved || levelFailed) return;
      if (moves >= currentLevel.parMoves) {
        if (currentLevel.darkMode) {
          darkRevealed = true;
          evaluateAndReact();
        }
        return;
      }
      const cell = grid[r]?.[c];
      if (!cell) return;

      if (cell.kind === 'mirror') {
        if (cell.fixed) {
          context.audio.play('error');
          mascotEmotion = '07_sasirmis';
          mascotMessage = 'Bu ayna kilitli! Diğer aynaları buna göre çevirmelisin.';
          render();
          return;
        }
        if (cell.fragile && cell.used) {
          context.audio.play('error');
          mascotEmotion = '07_sasirmis';
          mascotMessage = 'Kırılgan ayna hakkı doldu! İstersen bölümü sıfırlayabilirsin.';
          render();
          return;
        }

        cell.orientation = cell.orientation === '/' ? '\\' : '/';
        if (cell.fragile) {
          cell.used = true;
        }
        moves += 1;
        context.audio.play('click');
      } else if (cell.kind === 'splitter') {
        cell.orientation = cell.orientation === '/' ? '\\' : '/';
        moves += 1;
        context.audio.play('click');
      } else {
        return;
      }

      if (currentLevel.darkMode) {
        darkRevealed = false;
        mascotEmotion = moves >= currentLevel.parMoves ? '04_heyecanlanan' : '03_dusunen';
        mascotMessage =
          moves >= currentLevel.parMoves
            ? 'Tüm hamlelerini yaptın! Şimdi "Işığı Gönder" butonuna bas ve sonucu gör!'
            : 'Hazır olduğunda "Işığı Gönder" butonuna bas!';
        render();
        return;
      }

      evaluateAndReact();
    };

    const evaluateAndReact = (): void => {
      const trace = traceBeams(grid);

      if (trace.solved) {
        levelSolved = true;
        levelFailed = false;
        completedIds.add(currentLevel.id);
        const stars = calcStarRating(moves, currentLevel.parMoves);
        completedCount += 1;
        totalEarnedStars += stars;
        context.audio.play('success');
        mascotEmotion = stars === 3 ? '06_gulen' : '05_mutlu';
        mascotMessage =
          stars === 3
            ? 'Mükemmel! En az hamleyle tüm elmasları aydınlattın!'
            : 'Harika iş! Elmaslar parladı, sıradaki düzeneğe geçebilirsin.';
      } else if (moves >= currentLevel.parMoves) {
        levelFailed = true;
        context.audio.play('error');
        mascotEmotion = '08_bayilmis';
        mascotMessage =
          'Eyvah! Hamle hakkın doldu ve elmasa ulaşamadık... Başım döndü, bayılıyorum!';
      } else if (trace.litCrystals.size > 0) {
        mascotEmotion = '04_heyecanlanan';
        mascotMessage = 'Harika, bir elmas aydınlandı! Diğer elmasa da ışığı ulaştır.';
      } else {
        let wrongColorMsg = '';
        for (let r = 0; r < grid.length; r++) {
          for (let c = 0; c < grid.length; c++) {
            const cell = grid[r][c];
            if (cell.kind === 'crystal') {
              const rec = trace.crystalColors.get(cellKey(r, c)) ?? 0;
              const req = cell.color ?? 3;
              if (rec > 0 && rec !== req) {
                wrongColorMsg = `Elmasa ${BEAM_COLOR_NAME[rec]} ulaştı, ama ${BEAM_COLOR_NAME[req]} gerekiyor!`;
              }
            }
          }
        }
        mascotEmotion = wrongColorMsg ? '07_sasirmis' : '03_dusunen';
        mascotMessage = wrongColorMsg || currentLevel.hint;
      }

      render();
    };

    const goNextLevel = (): void => {
      context.audio.play('select');
      if (!isSurpriseLevel && currentIndex + 1 < curatedLevels.length) {
        currentIndex += 1;
        isSurpriseLevel = false;
        loadLevel(curatedLevels[currentIndex]);
      } else {
        proceduralCounter += 1;
        isSurpriseLevel = true;
        loadLevel(generateProceduralLevel(context.difficulty, proceduralCounter));
      }
    };

    const render = (): void => {
      const trace = traceBeams(grid);
      const showBeams = !currentLevel.darkMode || darkRevealed;
      const viewSize = currentLevel.size * CELL_SIZE;

      const bgMarkup = grid
        .map((row, r) => row.map((cell, c) => renderCellBackground(cell, r, c)).join(''))
        .join('');

      const piecesMarkup = grid
        .map((row, r) =>
          row.map((cell, c) => renderCellPiece(cell, r, c, trace, showBeams)).join('')
        )
        .join('');

      const beamsMarkup = showBeams ? renderBeamsOnlySvg(trace) : '';
      const impactsMarkup = showBeams ? renderImpactsSvg(trace) : '';
      const earnedStars = calcStarRating(moves, currentLevel.parMoves);

      const remainingMoves = Math.max(0, currentLevel.parMoves - moves);
      const movePillsMarkup = Array.from({ length: currentLevel.parMoves }, (_, i) => {
        const isActive = i < remainingMoves;
        return `<span class="ys-move-pill ${isActive ? 'is-active' : 'is-spent'}" aria-hidden="true"></span>`;
      }).join('');

      const crystalStatuses: { lit: boolean; hex: string }[] = [];
      for (let r = 0; r < grid.length; r++) {
        for (let c = 0; c < grid.length; c++) {
          const cell = grid[r][c];
          if (cell.kind === 'crystal') {
            crystalStatuses.push({
              lit: showBeams && trace.litCrystals.has(cellKey(r, c)),
              hex: BEAM_COLOR_HEX[cell.color ?? 3]
            });
          }
        }
      }
      const hudCrystalsMarkup = crystalStatuses
        .map((st, idx) => renderHudCrystal(st.lit, st.hex, `hc${idx}`))
        .join('');

      const gemTrackItems = curatedLevels
        .map((lvl, idx) => {
          const isCur = !isSurpriseLevel && lvl.id === currentLevel.id;
          const isDone = completedIds.has(lvl.id);
          const state: GemState = isCur ? 'current' : isDone ? 'done' : 'upcoming';
          return (
            renderGemButton({
              label: String(idx + 1),
              state,
              dataAttr: `data-select-level="${idx}"`,
              ariaLabel: `Bölüm ${idx + 1}: ${lvl.title} (yeniden başlatmak için tekrar tıkla)`,
              uid: `g${idx + 1}`
            }) + renderGemConnector()
          );
        })
        .join('');

      root.innerHTML = `
        <!-- Sol Sutun: Sol Alt Kosede Iri Bukalemun + Bulut Konusma Balonu & Ampul -->
        <aside class="yansima-left-col" aria-label="Maskot yönergesi">
          <div class="yansima-speech-bubble ${levelSolved ? 'is-win' : ''} ${levelFailed ? 'is-fail' : ''}" aria-live="polite">
            <svg class="yansima-cloud-bulb" viewBox="0 0 64 68" aria-hidden="true">
              <defs>
                <radialGradient id="ysBulbGrad" cx="42%" cy="38%" r="60%">
                  <stop offset="0%" stop-color="#FEF9C3" />
                  <stop offset="55%" stop-color="#FDE047" />
                  <stop offset="100%" stop-color="#F59E0B" />
                </radialGradient>
              </defs>
              <g transform="rotate(-12 32 34)">
                <!-- Isik huzme cizgileri -->
                <line x1="32" y1="3" x2="32" y2="10" stroke="#F59E0B" stroke-width="3.6" stroke-linecap="round" />
                <line x1="12" y1="12" x2="17" y2="17" stroke="#F59E0B" stroke-width="3.6" stroke-linecap="round" />
                <line x1="52" y1="12" x2="47" y2="17" stroke="#F59E0B" stroke-width="3.6" stroke-linecap="round" />
                <line x1="7" y1="31" x2="13" y2="31" stroke="#F59E0B" stroke-width="3.4" stroke-linecap="round" />
                <line x1="57" y1="31" x2="51" y2="31" stroke="#F59E0B" stroke-width="3.4" stroke-linecap="round" />
                <!-- Ampul cam govdesi -->
                <path
                  d="M 32 14 C 21 14, 15 22, 15 31 C 15 38, 20 43, 23 48 C 24 50, 24 52, 24 53 L 40 53 C 40 52, 40 50, 41 48 C 44 43, 49 38, 49 31 C 49 22, 43 14, 32 14 Z"
                  fill="url(#ysBulbGrad)"
                  stroke="#B45309"
                  stroke-width="2.2"
                  stroke-linejoin="round"
                />
                <!-- Ic parilti & tel -->
                <path d="M 24 24 C 22 28, 22 33, 24 36" fill="none" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round" opacity="0.88" />
                <path d="M 27 46 L 29 36 L 32 40 L 35 36 L 37 46" fill="none" stroke="#B45309" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" opacity="0.65" />
                <!-- Ampul duy kismi -->
                <rect x="24" y="52" width="16" height="5" rx="2.5" fill="#B45309" />
                <rect x="25.5" y="57.5" width="13" height="4" rx="2" fill="#92400E" />
                <path d="M 28 61.5 L 36 61.5 C 35 64.5, 29 64.5, 28 61.5 Z" fill="#78350F" />
              </g>
            </svg>

            <svg class="yansima-cloud-bg" viewBox="0 0 280 220" preserveAspectRatio="none" aria-hidden="true">
              <path
                class="yansima-cloud-shape"
                d="M 46 190 C 18 190, 6 168, 12 140 C 0 116, 4 78, 26 58 C 28 28, 56 10, 90 18 C 114 2, 162 2, 188 18 C 224 10, 254 28, 256 60 C 276 80, 280 118, 266 144 C 272 172, 256 196, 224 196 C 204 214, 164 216, 140 206 C 112 216, 72 214, 46 190 Z"
              />
            </svg>

            <svg class="yansima-cloud-tail" viewBox="0 0 44 30" aria-hidden="true">
              <path d="M 14 0 C 16 12, 12 22, 4 28 C 20 26, 32 16, 36 0 Z" />
            </svg>

            <div class="yansima-cloud-content">
              <div class="yansima-bubble-text" data-mascot-bubble></div>
              ${
                levelSolved
                  ? `
                    <div class="yansima-bubble-stars" aria-label="${earnedStars} yıldız">
                      ${'⭐'.repeat(earnedStars)}${'☆'.repeat(3 - earnedStars)}
                    </div>
                    <div class="yansima-bubble-actions">
                      <button type="button" class="yansima-mini-btn yansima-mini-btn-accent" data-action="next-level">
                        Sonraki Bölüm →
                      </button>
                      <button type="button" class="yansima-mini-btn" data-action="finish-session">
                        Turu Bitir
                      </button>
                    </div>
                  `
                  : ''
              }
              ${
                levelFailed
                  ? `
                    <div class="yansima-bubble-actions">
                      <button type="button" class="yansima-mini-btn yansima-mini-btn-retry" data-action="reset-level">
                        <svg class="ys-btn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>
                        <span>Tekrar Dene</span>
                      </button>
                    </div>
                  `
                  : ''
              }
            </div>
          </div>
          <img
            class="yansima-big-mascot"
            data-emotion="${mascotEmotion}"
            src="${getMascotSrc(1, mascotEmotion)}"
            width="512"
            height="512"
            decoding="sync"
            loading="eager"
            alt="YANSIMA bukalemun maskotu"
            draggable="false"
          />
        </aside>

        <!-- Orta Sutun: Ekranda Ortali Oyun Alani -->
        <div class="yansima-center-col">
          <div class="yansima-top-hud">
            <div class="ys-hud-group ${levelFailed ? 'is-empty' : ''}" aria-label="Kalan hamle: ${remainingMoves} / ${currentLevel.parMoves}">
              <span class="ys-hud-title">Kalan hamle</span>
              <div class="ys-moves-row">${movePillsMarkup}</div>
            </div>
            <div class="ys-hud-group" aria-label="Aydınlanan elmas: ${showBeams ? trace.litCrystals.size : 0} / ${trace.totalCrystals}">
              <span class="ys-hud-title">Elmas</span>
              <div class="ys-crystals-row">${hudCrystalsMarkup}</div>
            </div>
          </div>

          <div class="yansima-board-perspective">
            <section class="yansima-board-card ${currentLevel.darkMode && !darkRevealed ? 'is-dark-mode' : ''} ${levelFailed ? 'is-locked' : ''}">
              <div class="yansima-board-inner">
                <svg
                  class="yansima-svg"
                  viewBox="0 0 ${viewSize} ${viewSize}"
                  role="grid"
                  aria-label="YANSIMA ${currentLevel.size}x${currentLevel.size} ayna tahtası"
                >
                  ${bgMarkup}
                  ${beamsMarkup}
                  ${piecesMarkup}
                  ${impactsMarkup}
                </svg>
              </div>
            </section>
          </div>

          ${
            currentLevel.darkMode && !levelSolved && !levelFailed
              ? `
                <button type="button" class="yansima-dark-btn" data-action="send-light">
                  ⚡ Işığı Gönder
                </button>
              `
              : ''
          }

          <nav class="yansima-gem-track" aria-label="Bölüm seçimi">
            ${gemTrackItems}
            <div class="ys-surprise-group">
              ${renderGemButton({
                label: '?',
                state: 'surprise',
                active: isSurpriseLevel,
                dataAttr: 'data-action="random-level"',
                ariaLabel: 'Sürpriz bölüm — yeni rastgele düzenek üret',
                uid: 'gsurprise'
              })}
              <button type="button" class="ys-surprise-label" data-action="random-level">
                <span>Sürpriz</span>
                <span>bölüm</span>
              </button>
            </div>
          </nav>
        </div>
      `;

      runTypingBubble(mascotMessage);
    };

    const handleClick = (event: Event): void => {
      const target = event.target as HTMLElement | null;
      if (!target) return;

      const cellEl = target.closest<SVGElement>('[data-r][data-c]');
      if (cellEl) {
        handleRotateAt(Number(cellEl.dataset.r), Number(cellEl.dataset.c));
        return;
      }

      const levelBtn = target.closest<HTMLButtonElement>('[data-select-level]');
      if (levelBtn) {
        const idx = Number(levelBtn.dataset.selectLevel);
        if (idx >= 0 && idx < curatedLevels.length) {
          currentIndex = idx;
          isSurpriseLevel = false;
          context.audio.play('click');
          loadLevel(curatedLevels[idx]);
        }
        return;
      }

      const actionEl = target.closest<HTMLElement>('[data-action]');
      if (!actionEl) return;

      switch (actionEl.dataset.action) {
        case 'send-light':
          darkRevealed = true;
          context.audio.play('select');
          evaluateAndReact();
          break;
        case 'reset-level':
          context.audio.play('click');
          loadLevel(currentLevel);
          break;
        case 'random-level':
          proceduralCounter += 1;
          isSurpriseLevel = true;
          context.audio.play('select');
          loadLevel(generateProceduralLevel(context.difficulty, proceduralCounter));
          break;
        case 'next-level':
          goNextLevel();
          break;
        case 'finish-session':
          context.audio.play('success');
          context.finishGame({
            title: 'Harika Optik Yolculuk!',
            scoreLabel: `${completedCount} Bölüm • ${totalEarnedStars} ⭐`,
            summary: `YANSIMA oyununda ${completedCount} farklı ayna düzeneğini başarıyla çözdün.`,
            feedback:
              'Işığı yönlendirme ve uzamsal planlama becerin harika! İstersen yeni rastgele düzeneklerle tekrar oynayabilirsin.'
          });
          break;
      }
    };

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      const target = event.target as HTMLElement | null;
      const cellEl = target?.closest<SVGElement>('[data-r][data-c]');
      if (cellEl) {
        event.preventDefault();
        handleRotateAt(Number(cellEl.dataset.r), Number(cellEl.dataset.c));
      }
    };

    root.addEventListener('click', handleClick);
    root.addEventListener('keydown', handleKeyDown);
    render();

    this.unmount = () => {
      stopTyping();
      root.removeEventListener('click', handleClick);
      root.removeEventListener('keydown', handleKeyDown);
      root.remove();
    };
  },

  unmount(): void {
    // mount icinde guncellenir
  }
};

export default oyun1;
