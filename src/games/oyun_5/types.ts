export type FaceId = 'TOP' | 'BOTTOM' | 'FRONT' | 'BACK' | 'RIGHT' | 'LEFT';

export type Dir = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';

export type SealId = 'star' | 'moon' | 'drop' | 'flame' | 'leaf' | 'crystal';

export type SealStatus = 'INACTIVE' | 'ACTIVE' | 'COLLECTED' | 'LOCKED';

export type DifficultyLevel = 'kolay' | 'orta' | 'zor';

export type MissionType =
  | 'SINGLE_SEAL'
  | 'MULTIPLE_SEALS'
  | 'ORDERED_SEALS'
  | 'OPPOSITE_FACE'
  | 'HIDDEN_FACE'
  | 'MENTAL_ROTATION'
  | 'LIMITED_ROTATION';

export type LevelStatus = 'locked' | 'active' | 'completed' | 'surprise';

export type GameStateMode =
  | 'DIFFICULTY_SELECTION'
  | 'LEVEL_INITIALIZATION'
  | 'PLAYING'
  | 'WALKING'
  | 'ROTATING'
  | 'INSPECTING'
  | 'COLLECTING_SEAL'
  | 'QUESTION_ACTIVE'
  | 'QUESTION_FEEDBACK'
  | 'LEVEL_COMPLETED'
  | 'LEVEL_FAILED';

export type MentalRotationQuestionType =
  | 'OPPOSITE_FACE'
  | 'SINGLE_TURN'
  | 'POSITION_PREDICT'
  | 'DOUBLE_TURN';

export type TurnCommand = 'TURN_RIGHT' | 'TURN_LEFT' | 'TURN_FRONT' | 'TURN_BACK';

export interface QuizOption {
  id: string;
  label: string;
  sealId?: SealId;
  isCorrect: boolean;
}

export interface MentalRotationQuestion {
  id: string;
  type: MentalRotationQuestionType;
  prompt: string;
  /** Optional starting top/reference seal context shown clearly in UI */
  contextSeal?: SealId;
  contextLabel?: string;
  /** Ordered visual arrows representing the asked turn(s) */
  turns: TurnCommand[];
  options: QuizOption[];
  explanation: string;
  /** Non-destructive orientation resulting after applying asked turns (for feedback preview) */
  previewOrientation?: CubeOrientation;
}

export interface LevelDefinition {
  id: string;
  difficulty: DifficultyLevel;
  /** 1..5 (5 is surprise placeholder) */
  index: number;
  title: string;
  isSurprise: boolean;
  surpriseTheme?: string;
  missionType: MissionType;
  gridSize: GridSize;
  startFace: FaceId;
  /** Seals that must be collected to finish the level */
  targetSeals: readonly SealId[];
  orderedCollection: boolean;
  /** Hide target seal identity in HUD & 3D highlights until collected (e.g. OPPOSITE_FACE) */
  hideTargetIdentity: boolean;
  referenceSeal?: SealId;
  /** Prompt shown in Buk's cloud bubble */
  prompt: string;
  /** Inclusive target range for minimum rotations required to complete the mission */
  minRotationsRange: readonly [number, number];
  /** Extra rotation allowance added on top of exact minimum required rotations */
  extraRotationAllowance: number;
  activeEdgeCount: number;
  /** Physical edges forced closed (e.g. "TOP:RIGHT") */
  closedEdges: readonly string[];
  deadEndDensity: number;
  loopProbability: number;
  requireDirectFirstMissionEdge: boolean;
  /** Mental rotation question types scheduled during the level */
  questionSchedule: readonly MentalRotationQuestionType[];
}

export interface MissionSolveResult {
  reachable: boolean;
  withinBudget: boolean;
  minimumRotations: number;
  minWalkAtMinRotations: number;
  minimumWalkingSteps: number;
  budgetUsedRotations: number;
  solutionOrder: SealId[];
  solutionPath: SolutionStep[];
}

export interface MissionData {
  level: LevelDefinition;
  maze: MazeData;
  /** Exact multi-seal solution result over the full mission */
  solve: MissionSolveResult;
  /** Exact rotation budget = solve.minimumRotations + level.extraRotationAllowance */
  allowedRotations: number;
  /** Scheduled mental rotation questions generated from real cube orientations */
  questions: MentalRotationQuestion[];
  /** Whether a static fallback maze was needed for this mission */
  usedFallback: boolean;
  attempts: number;
  generationTimeMs: number;
}

export type GridSize = 5 | 7 | 9 | 11 | 13;

export type CellType = 'VOID' | 'PATH' | 'START' | 'EXIT' | 'SEAL';

export type IntVec3 = readonly [number, number, number];

export interface CubeOrientation {
  /** World-space direction of cube-local +X */
  readonly x: IntVec3;
  /** World-space direction of cube-local +Y */
  readonly y: IntVec3;
  /** World-space direction of cube-local +Z */
  readonly z: IntVec3;
}

export interface FaceBasis {
  readonly right: IntVec3;
  readonly up: IntVec3;
  readonly normal: IntVec3;
}

export interface GridCoord {
  col: number;
  row: number;
}

export interface FacePosition {
  faceId: FaceId;
  row: number;
  col: number;
}

export interface MazeCell {
  faceId: FaceId;
  row: number;
  col: number;
  type: CellType;
  walkable: boolean;
  isStart: boolean;
  isExit: boolean;
  isSeal: boolean;
  sealId: SealId | null;
  neighbors: string[];
}

export interface EdgeConnection {
  /** Unique physical edge key, e.g. "TOP:RIGHT<->RIGHT:UP" */
  id: string;
  faceA: FaceId;
  dirA: Dir;
  indexA: number;
  faceB: FaceId;
  dirB: Dir;
  indexB: number;
  flipped: boolean;
  /** Physical adjacency always exists; `active` controls whether traversal is open */
  active: boolean;
}

export interface SproutSpot {
  col: number;
  row: number;
  scale?: number;
  rotDeg?: number;
}

export interface FaceDef {
  readonly id: FaceId;
  readonly seal: SealId;
  readonly labelTr: string;
  readonly basis: FaceBasis;
  /** NxN grid rows of '#' (teal wall) or '.' (cream walkable path) */
  readonly rows: readonly string[];
  readonly sealCoord: GridCoord;
  readonly sparkles?: boolean;
  readonly sprouts?: readonly SproutSpot[];
}

export interface PortalMapping {
  fromFace: FaceId;
  fromDir: Dir;
  fromIndex: number;
  toFace: FaceId;
  toEdge: Dir;
  toIndex: number;
  flipped: boolean;
}

export interface SolutionStep {
  from: FacePosition;
  to: FacePosition;
  kind: 'WALK' | 'ROTATE';
  dir: Dir;
}

export interface SolveResult {
  reachable: boolean;
  withinBudget: boolean;
  /** A: minimum face transitions across any path */
  minimumRotations: number;
  /** B: minimum walking steps among paths achieving `minimumRotations` */
  minWalkAtMinRotations: number;
  /** C: minimum walking steps using `<= allowedRotations` */
  minimumWalkingSteps: number;
  budgetUsedRotations: number;
  /** Full step-by-step path achieving C (within budget) */
  solutionPath: SolutionStep[];
  /** Full step-by-step path achieving B (minimum rotations) */
  minRotationPath: SolutionStep[];
}

export interface ValidationResult {
  valid: boolean;
  seed: number;
  gridSize: number;
  faceCount: number;
  walkableCellCount: number;
  activeEdgeCount: number;
  minimumRotations: number;
  allowedRotations: number;
  minWalkAtMinRotations: number;
  minimumWalkingSteps: number;
  budgetUsedRotations: number;
  deadEndCount: number;
  connected: boolean;
  allFacesReachable: boolean;
  targetReachable: boolean;
  errors: string[];
}

export interface MazeData {
  seed: number;
  generatorVersion: string;
  gridSize: number;
  faces: Record<FaceId, FaceDef>;
  /** Rich per-cell structured grid keyed by FaceId */
  cells: Record<FaceId, MazeCell[][]>;
  startPosition: FacePosition;
  targetPosition: FacePosition;
  sealPositions: Record<SealId, FacePosition>;
  edgeConnections: EdgeConnection[];
  allowedRotations: number;
  minimumRotations: number;
  minWalkAtMinRotations: number;
  minimumWalkingSteps: number;
  budgetUsedRotations: number;
  solutionPath: SolutionStep[];
  validationResult: ValidationResult;
  attempts: number;
  usedFallback: boolean;
  generationTimeMs: number;
  signature: string;
}

export type CameraMode = 'OVERVIEW' | 'FACE';

export type TransitionPhase =
  | 'IDLE'
  | 'WALKING_STEP'
  | 'PRE_WALK'
  | 'APPROACH'
  | 'ZOOM_OUT'
  | 'SHOW_EDGE'
  | 'ROTATE_CUBE'
  | 'ZOOM_IN'
  | 'STEP_IN'
  | 'CAMERA_TOGGLE';

export interface DebugSnapshot {
  seed: number;
  generatorVersion: string;
  gridSize: number;
  activeFace: FaceId;
  activeSeal: SealId;
  targetFace: FaceId;
  explorer: GridCoord;
  facingDir: Dir;
  hasStarted: boolean;
  goalReached: boolean;
  atPortalEdge: Dir | null;
  walkableCellCount: number;
  deadEndCount: number;
  activeEdgeCount: number;
  minimumRotations: number;
  allowedRotations: number;
  minimumWalkingSteps: number;
  generationTimeMs: number;
  validationValid: boolean;
  validationErrors: string[];
  attempts: number;
  usedFallback: boolean;
  cameraMode: CameraMode;
  phase: TransitionPhase;
  lastExitEdge: Dir | null;
  lastEntryEdge: Dir | null;
  lastTargetIndex: number | null;
  turnsLeft: number;
  maxTurns: number;
  unlimitedTurns: boolean;
  fps: number;
  drawCalls: number;
  triangles: number;
  orientationKey: string;
  solutionSummary: string | null;
  // Faz 4 fields
  difficulty: DifficultyLevel;
  levelId: string;
  levelTitle: string;
  missionType: MissionType;
  targetSeals: readonly SealId[];
  collectedSeals: readonly SealId[];
  nextTargetSeal: SealId | null;
  remainingMinRotations: number;
  inspectionCount: number;
  inspectionLimit: number;
  remainingHints: number;
  hintLimit: number;
  questionCount: number;
  correctAnswers: number;
  gameState: GameStateMode;
}
