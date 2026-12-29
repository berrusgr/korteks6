export type Dir = 'N' | 'E' | 'S' | 'W';

/**
 * RGB bitmask renk sistemi:
 * 1 = Kirmizi, 2 = Yesil, 4 = Mavi
 * 3 = Sari (K+Y), 5 = Magenta (K+M), 6 = Camgobegi (Y+M), 7 = Beyaz (K+Y+M)
 */
export type BeamColor = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export type MirrorOrientation = '/' | '\\';

export type CellKind =
  | 'empty'
  | 'source'
  | 'mirror'
  | 'block'
  | 'crystal'
  | 'splitter'
  | 'filter';

export interface CellState {
  kind: CellKind;
  dir?: Dir;
  color?: BeamColor;
  orientation?: MirrorOrientation;
  fixed?: boolean;
  fragile?: boolean;
  used?: boolean;
}

export interface PlacedCell extends CellState {
  r: number;
  c: number;
}

export interface LevelDef {
  id: string;
  title: string;
  size: number;
  parMoves: number;
  darkMode?: boolean;
  hint: string;
  cells: PlacedCell[];
}

export interface BeamSegment {
  r1: number;
  c1: number;
  r2: number;
  c2: number;
  color: BeamColor;
}

export interface BeamImpact {
  r: number;
  c: number;
  color: BeamColor;
}

export interface TraceResult {
  segments: BeamSegment[];
  impacts: BeamImpact[];
  crystalColors: Map<string, number>;
  litCrystals: Set<string>;
  totalCrystals: number;
  solved: boolean;
}

export const BEAM_COLOR_HEX: Record<number, string> = {
  1: '#F96352', // Kirmizi / Mercan
  2: '#22C55E', // Yesil / Zumrut
  3: '#FACC15', // Sari / Altin
  4: '#3B82F6', // Mavi
  5: '#D946EF', // Magenta
  6: '#06B6D4', // Camgobegi
  7: '#FFFFFF'  // Beyaz
};

export const BEAM_COLOR_NAME: Record<number, string> = {
  1: 'Kırmızı',
  2: 'Yeşil',
  3: 'Sarı',
  4: 'Mavi',
  5: 'Magenta',
  6: 'Camgöbeği',
  7: 'Beyaz'
};
