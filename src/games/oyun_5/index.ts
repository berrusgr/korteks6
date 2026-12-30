import * as THREE from 'three';
import type { GameContext, GameModule } from '../../core/game_types';
import { getMascotSrc } from '../../core/mascot';
import { KUP_CONFIG } from './config';
import {
  ALL_DIRS,
  FACE_BASES,
  IDENTITY_ORIENTATION,
  applyOrientation,
  cellToLocalPos,
  computePortalMapping,
  computeWorldRollAxis,
  coordToEdgeIndex,
  dirToDelta,
  edgeIndexToCoord,
  edgeSeamLocalPos,
  getEdgeLocalVec,
  oppositeDir,
  orientationKey,
  rotateOrientation90
} from './cube_math';
import { createKupScene } from './cube_scene';
import {
  DIFFICULTY_CONFIG,
  FACE_SEAL_MAP,
  LEVEL_DEFINITIONS,
  SEAL_LABELS_TR,
  getNormalLevels
} from './difficulty_config';
import { buildBukHint } from './hint_engine';
import { KupAudioEngine } from './kup_audio';
import { PedagogicalFeedbackEngine, computeLevelStars } from './feedback_engine';
import { isActivePortalAt } from './maze_graph';
import { createRandomSeed } from './maze_seed';
import { validateMaze } from './maze_validator';
import { generateMission } from './mission_generator';
import { computeRemainingMinRotations, solveMission } from './mission_solver';
import { generateQuizQuestion } from './rotation_quiz';
import {
  MAX_COMMAND_BLOCKS,
  MAX_COMMAND_REPEAT,
  addAndMergeCommand,
  expandCommandsToSteps
} from './command_engine';
import {
  generateInvisiblePathMission,
  generateMissingSealMission,
  generatePlanAndRunMission
} from './surprise_generator';
import {
  renderCommandPanel,
  renderMissingSealQuizCard,
  renderSurpriseIntroCard
} from './surprise_ui';
import type {
  AnySurpriseMission,
  CommandBlock,
  CommandType,
  ExpandedCommandStep,
  SurprisePhase
} from './surprise_types';
import type {
  CameraMode,
  CubeOrientation,
  DifficultyLevel,
  Dir,
  FaceId,
  GameStateMode,
  GridCoord,
  IntVec3,
  LevelStatus,
  MentalRotationQuestion,
  MissionData,
  PortalMapping,
  SealId,
  SealStatus,
  TransitionPhase
} from './types';
import {
  SEAL_ORDER,
  renderDebugPanelContent,
  renderHudSealSvg,
  renderKupGemTrack,
  renderQuizCardContent
} from './ui_markup';
import './kup.css';

const MSG_START = 'Başlamak için kâşife dokun.';
const MSG_LEVEL_DONE = 'Tebrikler! Bütün mühürleri topladın.';
const MSG_ALL_NORMAL_DONE = 'Tebrikler! Bu zorluktaki 4 bölümü de tamamladın.';
const MSG_LEVEL_FAIL = 'Bu rotayla tüm mühürlere ulaşamazsın. Başka bir yol deneyelim.';

const COLLECT_ANIM_MS = 620;

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function easeInCubic(t: number): number {
  return t * t * t;
}

function orientationToQuat(ori: CubeOrientation): THREE.Quaternion {
  const m = new THREE.Matrix4().makeBasis(
    new THREE.Vector3(...ori.x),
    new THREE.Vector3(...ori.y),
    new THREE.Vector3(...ori.z)
  );
  return new THREE.Quaternion().setFromRotationMatrix(m);
}

interface CameraPose {
  pos: THREE.Vector3;
  quat: THREE.Quaternion;
  zoom: number;
}

function buildOverviewPose(azDegOffset = 0, elDegOffset = 0): CameraPose {
  const {
    overviewAzimuthDeg,
    overviewElevationDeg,
    overviewDistance,
    overviewZoom,
    overviewCenterYOffset
  } = KUP_CONFIG.camera;
  const az = ((overviewAzimuthDeg + azDegOffset) * Math.PI) / 180;
  const elDeg = Math.max(-72, Math.min(72, overviewElevationDeg + elDegOffset));
  const el = (elDeg * Math.PI) / 180;
  const x = overviewDistance * Math.cos(el) * Math.sin(az);
  const y = overviewDistance * Math.sin(el);
  const z = overviewDistance * Math.cos(el) * Math.cos(az);
  const pos = new THREE.Vector3(x, y, z);
  const target = new THREE.Vector3(0, overviewCenterYOffset, 0);
  const lookMat = new THREE.Matrix4().lookAt(pos, target, new THREE.Vector3(0, 1, 0));
  const quat = new THREE.Quaternion().setFromRotationMatrix(lookMat);
  return { pos, quat, zoom: overviewZoom };
}

function buildFacePose(ori: CubeOrientation, faceId: FaceId): CameraPose {
  const { faceDistance, faceZoom, faceCenterYOffset } = KUP_CONFIG.camera;
  const normalW = new THREE.Vector3(...applyOrientation(ori, FACE_BASES[faceId].normal));
  const upW = new THREE.Vector3(...applyOrientation(ori, FACE_BASES[faceId].up));
  const pos = normalW.clone().multiplyScalar(faceDistance);
  const target = new THREE.Vector3(0, faceCenterYOffset, 0);
  const lookMat = new THREE.Matrix4().lookAt(pos, target, upW);
  const quat = new THREE.Quaternion().setFromRotationMatrix(lookMat);
  return { pos, quat, zoom: faceZoom };
}

function getPortalDirAt(mission: MissionData, faceId: FaceId, coord: GridCoord): Dir | null {
  const N = mission.maze.gridSize;
  const checks: { dir: Dir; onEdge: boolean }[] = [
    { dir: 'UP', onEdge: coord.row === 0 },
    { dir: 'DOWN', onEdge: coord.row === N - 1 },
    { dir: 'LEFT', onEdge: coord.col === 0 },
    { dir: 'RIGHT', onEdge: coord.col === N - 1 }
  ];
  for (const ch of checks) {
    if (!ch.onEdge) continue;
    const edgeIdx = coordToEdgeIndex(coord, ch.dir);
    if (isActivePortalAt(mission.maze.edgeConnections, faceId, ch.dir, edgeIdx)) {
      return ch.dir;
    }
  }
  return null;
}

function hasClosedEdgeAt(mission: MissionData, faceId: FaceId, coord: GridCoord): boolean {
  const N = mission.maze.gridSize;
  const checks: { dir: Dir; onEdge: boolean }[] = [
    { dir: 'UP', onEdge: coord.row <= 1 },
    { dir: 'DOWN', onEdge: coord.row >= N - 2 },
    { dir: 'LEFT', onEdge: coord.col <= 1 },
    { dir: 'RIGHT', onEdge: coord.col >= N - 2 }
  ];
  return checks.some((ch) =>
    ch.onEdge &&
    mission.maze.edgeConnections.some(
      (conn) =>
        !conn.active &&
        ((conn.faceA === faceId && conn.dirA === ch.dir) ||
          (conn.faceB === faceId && conn.dirB === ch.dir))
    )
  );
}

function isCellWalkable(mission: MissionData, faceId: FaceId, col: number, row: number): boolean {
  const N = mission.maze.gridSize;
  if (row < 0 || row >= N || col < 0 || col >= N) return false;
  return mission.maze.faces[faceId].rows[row]?.[col] === '.';
}

function isJunctionAt(
  mission: MissionData,
  faceId: FaceId,
  coord: GridCoord,
  moveDir: Dir
): boolean {
  const perpDirs: Dir[] =
    moveDir === 'UP' || moveDir === 'DOWN' ? ['LEFT', 'RIGHT'] : ['UP', 'DOWN'];
  for (const pd of perpDirs) {
    const d = dirToDelta(pd);
    if (isCellWalkable(mission, faceId, coord.col + d.col, coord.row + d.row)) {
      return true;
    }
  }
  return false;
}

function mapKeyToDir(key: string): Dir | null {
  switch (key) {
    case 'ArrowUp':
    case 'w':
    case 'W':
      return 'UP';
    case 'ArrowDown':
    case 's':
    case 'S':
      return 'DOWN';
    case 'ArrowLeft':
    case 'a':
    case 'A':
      return 'LEFT';
    case 'ArrowRight':
    case 'd':
    case 'D':
      return 'RIGHT';
    default:
      return null;
  }
}

interface ActiveStep {
  from: GridCoord;
  to: GridCoord;
  dir: Dir;
  elapsed: number;
  duration: number;
  fromCorridor: boolean;
}

interface ActiveTransition {
  token: number;
  portal: PortalMapping;
  fromFace: FaceId;
  fromDir: Dir;
  fromCoord: GridCoord;
  destCoord: GridCoord;
  endOri: CubeOrientation;
  startQuat: THREE.Quaternion;
  endQuat: THREE.Quaternion;
  rollAxis: IntVec3;
  rollSign: 1 | -1;
  skipZoomOut: boolean;
  elapsed: number;
  fromPose: CameraPose;
  overviewPose: CameraPose;
  toPose: CameraPose;
  camFrom: CameraPose;
  camTo: CameraPose;
}

let activeCleanup: (() => void) | null = null;

export type GoalReachedListener = (seal: SealId, face: FaceId, coord: GridCoord) => void;

function mountKup(
  container: HTMLElement,
  context: GameContext,
  onGoalReached?: GoalReachedListener
): void {
  if (activeCleanup) {
    activeCleanup();
    activeCleanup = null;
  }

  const tileLift = KUP_CONFIG.geometry.pathHeight - 0.002;
  const root = document.createElement('div');
  root.className = 'kup-root';

  root.innerHTML = `
    <aside class="kup-left-col" aria-label="Maskot yönergesi">
      <div class="kup-speech-bubble" data-kup-cloud aria-live="polite">
        <button type="button" class="kup-cloud-bulb-btn" data-hint-btn title="İpucu al" aria-label="İpucu al">
          <svg class="kup-cloud-bulb" viewBox="0 0 64 68" aria-hidden="true">
            <defs>
              <radialGradient id="kupBulbGrad" cx="42%" cy="38%" r="60%">
                <stop offset="0%" stop-color="#FEF9C3" />
                <stop offset="55%" stop-color="#FDE047" />
                <stop offset="100%" stop-color="#F59E0B" />
              </radialGradient>
            </defs>
            <g transform="rotate(-12 32 34)">
              <line x1="32" y1="3" x2="32" y2="10" stroke="#F59E0B" stroke-width="3.6" stroke-linecap="round" />
              <line x1="12" y1="12" x2="17" y2="17" stroke="#F59E0B" stroke-width="3.6" stroke-linecap="round" />
              <line x1="52" y1="12" x2="47" y2="17" stroke="#F59E0B" stroke-width="3.6" stroke-linecap="round" />
              <line x1="7" y1="31" x2="13" y2="31" stroke="#F59E0B" stroke-width="3.4" stroke-linecap="round" />
              <line x1="57" y1="31" x2="51" y2="31" stroke="#F59E0B" stroke-width="3.4" stroke-linecap="round" />
              <path d="M 32 14 C 21 14, 15 22, 15 31 C 15 38, 20 43, 23 48 C 24 50, 24 52, 24 53 L 40 53 C 40 52, 40 50, 41 48 C 44 43, 49 38, 49 31 C 49 22, 43 14, 32 14 Z" fill="url(#kupBulbGrad)" stroke="#B45309" stroke-width="2.2" stroke-linejoin="round" />
              <path d="M 24 24 C 22 28, 22 33, 24 36" fill="none" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round" opacity="0.88" />
              <path d="M 27 46 L 29 36 L 32 40 L 35 36 L 37 46" fill="none" stroke="#B45309" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" opacity="0.65" />
              <rect x="24" y="52" width="16" height="5" rx="2.5" fill="#B45309" />
              <rect x="25.5" y="57.5" width="13" height="4" rx="2" fill="#92400E" />
              <path d="M 28 61.5 L 36 61.5 C 35 64.5, 29 64.5, 28 61.5 Z" fill="#78350F" />
            </g>
          </svg>
          <span class="kup-hint-badge" data-hint-badge hidden></span>
        </button>
        <svg class="kup-cloud-bg" viewBox="0 0 280 220" preserveAspectRatio="none" aria-hidden="true">
          <path class="kup-cloud-shape" d="M 46 190 C 18 190, 6 168, 12 140 C 0 116, 4 78, 26 58 C 28 28, 56 10, 90 18 C 114 2, 162 2, 188 18 C 224 10, 254 28, 256 60 C 276 80, 280 118, 266 144 C 272 172, 256 196, 224 196 C 204 214, 164 216, 140 206 C 112 216, 72 214, 46 190 Z" />
        </svg>
        <svg class="kup-cloud-tail" viewBox="0 0 44 30" aria-hidden="true">
          <path d="M 14 0 C 16 12, 12 22, 4 28 C 20 26, 32 16, 36 0 Z" />
        </svg>
        <div class="kup-bubble-text" data-kup-bubble>${MSG_START}</div>
        <div class="kup-bubble-actions" data-bubble-actions hidden></div>
      </div>
      <button type="button" class="kup-mascot-btn" data-mascot-hint-btn title="Buk'tan ipucu iste" aria-label="Buk'tan ipucu iste">
        <img
          class="kup-mascot-img"
          data-kup-mascot
          src="${getMascotSrc(5, '03_dusunen')}"
          width="512"
          height="512"
          decoding="sync"
          loading="eager"
          alt="Mavi düşünen bukalemun maskotu Buk"
          draggable="false"
        />
      </button>
    </aside>

    <div class="kup-center-col">
      <div class="kup-rotate-tip" aria-live="polite">Daha rahat oynamak için telefonunu yatay çevirebilirsin.</div>
      <div class="kup-top-hud">
        <div class="kup-hud-group" data-turns-group>
          <span class="kup-hud-title">Kalan dönüş</span>
          <div class="kup-turns-row" data-turns-row></div>
        </div>
        <button type="button" class="kup-inspect-btn" data-inspect-btn aria-pressed="false" title="Küpü sürükleyerek incele">
          <span>Küpü İncele</span>
          <span class="kup-inspect-badge" data-inspect-badge hidden></span>
        </button>
        <div class="kup-hud-group">
          <span class="kup-hud-title">Mühürler</span>
          <div class="kup-seals-row" data-seals-row></div>
        </div>
      </div>

      <div class="kup-canvas-wrap" data-canvas-wrap>
        <canvas class="kup-canvas" data-kup-canvas tabindex="0" aria-label="3D Dönen Labirent küpü"></canvas>
      </div>

      <div class="kup-preview-bar" data-preview-bar hidden>
        <span class="kup-preview-label" data-preview-label>İnceleme</span>
        <div class="kup-preview-track"><div class="kup-preview-fill" data-preview-fill></div></div>
      </div>

      <div class="kup-s-intro-backdrop" data-s-intro hidden></div>

      <div class="kup-quiz-card" data-quiz-card hidden role="region" aria-label="Zihinsel döndürme sorusu"></div>

      <nav class="kup-gem-track" data-gem-track aria-label="Bölüm şeridi"></nav>
    </div>

    <aside class="kup-cmd-panel" data-cmd-panel hidden aria-label="Komut planlama paneli"></aside>
    <aside class="kup-debug-panel" data-debug-panel hidden aria-label="Debug paneli"></aside>
  `;

  container.replaceChildren(root);

  const cloudEl = root.querySelector<HTMLElement>('[data-kup-cloud]')!;
  const bubbleEl = root.querySelector<HTMLElement>('[data-kup-bubble]')!;
  const bubbleActionsEl = root.querySelector<HTMLElement>('[data-bubble-actions]')!;
  const mascotImg = root.querySelector<HTMLImageElement>('[data-kup-mascot]')!;
  const hintBtn = root.querySelector<HTMLButtonElement>('[data-hint-btn]')!;
  const hintBadge = root.querySelector<HTMLElement>('[data-hint-badge]')!;
  const inspectBtn = root.querySelector<HTMLButtonElement>('[data-inspect-btn]')!;
  const inspectBadge = root.querySelector<HTMLElement>('[data-inspect-badge]')!;
  const canvasWrap = root.querySelector<HTMLElement>('[data-canvas-wrap]')!;
  const canvas = root.querySelector<HTMLCanvasElement>('[data-kup-canvas]')!;
  const turnsRow = root.querySelector<HTMLElement>('[data-turns-row]')!;
  const sealsRow = root.querySelector<HTMLElement>('[data-seals-row]')!;
  const gemTrack = root.querySelector<HTMLElement>('[data-gem-track]')!;
  const quizCard = root.querySelector<HTMLElement>('[data-quiz-card]')!;
  const previewBar = root.querySelector<HTMLElement>('[data-preview-bar]')!;
  const previewLabel = root.querySelector<HTMLElement>('[data-preview-label]')!;
  const previewFill = root.querySelector<HTMLElement>('[data-preview-fill]')!;
  const surpriseIntroEl = root.querySelector<HTMLElement>('[data-s-intro]')!;
  const cmdPanel = root.querySelector<HTMLElement>('[data-cmd-panel]')!;
  const debugPanel = root.querySelector<HTMLElement>('[data-debug-panel]')!;

  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  let kupScene: ReturnType<typeof createKupScene>;
  try {
    kupScene = createKupScene(canvas);
  } catch {
    container.innerHTML = `<div class="kup-webgl-fallback"><h2>3B Görünüm Başlatılamadı</h2><p>Bu tarayıcıda WebGL desteği kapalı görünüyor. Lütfen güncel bir tarayıcı ile tekrar deneyin.</p></div>`;
    return;
  }

  const kupAudio = new KupAudioEngine(context.audio);
  const feedback = new PedagogicalFeedbackEngine();
  let helpModalPaused = false;
  let lastActionAtMs = performance.now();
  let idleNudgeShown = false;
  let firstStepDone = false;
  let lastPortalNotifyKey = '';
  let missingCheckedCount = 0;
  let animStateOverride: 'IDLE' | 'BLOCKED' | 'LANDING' | 'COLLECTING' | 'CELEBRATING' = 'IDLE';
  let animOverrideTimer: number | null = null;
  let lowFpsStreak = 0;
  let highFpsStreak = 0;
  let currentQuality: 'HIGH' | 'MEDIUM' | 'LOW' = 'HIGH';

  const setTempAnimState = (st: 'BLOCKED' | 'LANDING' | 'COLLECTING', ms: number) => {
    animStateOverride = st;
    if (animOverrideTimer !== null) window.clearTimeout(animOverrideTimer);
    animOverrideTimer = window.setTimeout(() => {
      animStateOverride = 'IDLE';
      animOverrideTimer = null;
    }, ms);
  };

  const syncDynamicHelpRules = () => {
    if (!context.setHelpRules) return;
    if (activeSurprise?.mode === 'EASY_SURPRISE_MISSING_SEAL') {
      context.setHelpRules([
        'Altı mührün küp üzerindeki yerini dikkatlice incele.',
        'Kaybolan mührü üç seçenek arasından bul.',
        'Kâşifi yürütüp doğru kaideye ulaş; istersen 2 kez hatırlatma kullan.'
      ]);
    } else if (activeSurprise?.mode === 'MEDIUM_SURPRISE_INVISIBLE_PATH') {
      context.setHelpRules([
        'Altın ışıklı güzergâhı dikkatlice izle ve aklında tut.',
        'Işık söndüğünde yalnızca yakın çevreni görerek ilerle.',
        'Sıradaki birkaç adımı görmek için ampulden 2 kez Yolu Hatırla alabilirsin.'
      ]);
    } else if (activeSurprise?.mode === 'HARD_SURPRISE_PLAN_AND_RUN') {
      context.setHelpRules([
        'Hareket komutlarını ekle ve tekrar sayılarını (×1–×9) ayarla.',
        'Geçit karesinde yüz değiştirmek için "Yüz Değiştir" komutunu ekle.',
        'Çalıştır veya Adım Adım ile dene; hata çıkarsa bloğu düzeltip tekrar çalıştır.'
      ]);
    } else {
      context.setHelpRules([
        'Yön tuşları, WASD veya krem taşlara dokunarak kâşifi yürüt.',
        'Geçit karesinde dışarı çıkan oka basarak küpü 90° döndür.',
        'Küpü İncele ile yüzlere bak, ampulden kademeli ipucu al ve tüm mühürleri topla!'
      ]);
    }
  };

  const unsubHelpToggle = context.onHelpToggle?.((open) => {
    helpModalPaused = open;
    if (!open) lastFrameTime = performance.now();
  });

  // --- In-memory difficulty & progression state (NO localStorage!) ---
  let difficulty: DifficultyLevel = context.difficulty;
  let currentLevelIdx = 0; // 0..3 normal levels
  const unlockedByDiff: Record<DifficultyLevel, number> = { kolay: 0, orta: 0, zor: 0 };
  const completedByDiff: Record<DifficultyLevel, Set<number>> = {
    kolay: new Set(),
    orta: new Set(),
    zor: new Set()
  };

  let currentMission!: MissionData;
  let showSolutionSummary = false;

  // --- Live gameplay state machine ---
  let gameState: GameStateMode = 'LEVEL_INITIALIZATION';
  let activeFace: FaceId = 'TOP';
  let explorerCoord: GridCoord = { col: 1, row: 1 };
  let facingDir: Dir = KUP_CONFIG.startFacing;
  let orientation: CubeOrientation = IDENTITY_ORIENTATION;
  let cameraMode: CameraMode = 'OVERVIEW';
  let hasStarted = false;
  let phase: TransitionPhase = 'IDLE';
  let turnsLeft = 3;
  let unlimitedTurns = false;
  let debugVisible = false;
  let lastExitEdge: Dir | null = null;
  let lastEntryEdge: Dir | null = null;
  let lastTargetIndex: number | null = null;

  // Seal tracking
  let collectedSeals: SealId[] = [];
  let transientMsg: string | null = null;
  let transientTimer: number | null = null;

  // Inspection & hint tracking
  let inspectionCount = 0;
  let hintsUsed = 0;
  let inspectAzOffset = 0;
  let inspectElOffset = 0;
  let isDraggingOrbit = false;
  let dragStartPt: { x: number; y: number } | null = null;
  let dragStartAz = 0;
  let dragStartEl = 0;
  let didOrbitDrag = false;

  // Mental rotation quiz tracking
  let triggeredQuestionIds = new Set<string>();
  let activeQuestion: MentalRotationQuestion | null = null;
  let quizFeedback: { correct: boolean; message: string } | null = null;
  let questionsShownCount = 0;
  let correctAnswersCount = 0;
  let quizReturnPose: CameraPose | null = null;
  let sealCollectTimer: number | null = null;
  let pendingPostCollectQuiz: MentalRotationQuestion | null = null;
  let pendingFinishAfterCollect = false;
  let faceRotationCount = 0;

  // Controls & animation buffers
  let runToken = 0;
  let heldDirs: Dir[] = [];
  let portalStopLockDir: Dir | null = null;
  let queuedDir: Dir | null = null;
  let corridorQueue: Dir[] = [];
  let activeStep: ActiveStep | null = null;
  let activeTransition: ActiveTransition | null = null;
  let camToggleElapsed = 0;
  let camToggleStart: CameraPose | null = null;
  let camToggleEnd: CameraPose | null = null;
  let lastTapTime = 0;
  let lastTapPos: { x: number; y: number } | null = null;

  let lastFrameTime = performance.now();
  const startTimeMs = performance.now();
  let fpsAccum = 0;
  let fpsFrames = 0;
  let currentFps = 60;
  let rafId = 0;
  let disposed = false;

  // --- Faz 5 Surprise Mode State ---
  let activeSurprise: AnySurpriseMission | null = null;
  let surprisePhase: SurprisePhase | null = null;
  let surpriseJustUnlocked = false;
  let surpriseUnlockTimer: number | null = null;

  // Missing Seal state
  let missingTourElapsed = 0;
  let missingTourDuration = 12;
  let missingTourIsRecall = false;
  let missingWrongPicked = new Set<SealId>();
  let missingShakingId: SealId | null = null;
  let missingWrongCount = 0;
  let revealedPedestalFaces = new Set<FaceId>();
  let missingRecallsUsed = 0;

  // Invisible Path state
  let visitedCellKeys = new Set<string>();
  let playerTakenCells: { faceId: FaceId; col: number; row: number }[] = [];
  let pathPreviewSteps: { faceId: FaceId; col: number; row: number }[] = [];
  let pathPreviewIdx = 0;
  let pathPreviewTimer = 0;
  let pathRecallGlowCells: { faceId: FaceId; col: number; row: number }[] = [];
  let pathRecallTimer: number | null = null;
  let pathRecallsUsed = 0;
  let pathRevealTimer: number | null = null;

  // Planla ve Çalıştır state
  let cmdBlocks: CommandBlock[] = [];
  let cmdUndoStack: CommandBlock[][] = [];
  let cmdSelectedIdx: number | null = null;
  let cmdExpandedQueue: ExpandedCommandStep[] = [];
  let cmdQueueIdx = 0;
  let cmdActiveBlockIdx: number | null = null;
  let cmdActiveRepeatIdx: number | null = null;
  let cmdActiveRepeatTotal: number | null = null;
  let cmdCompletedBlocks = 0;
  let cmdErrorBlockIdx: number | null = null;
  let cmdErrorMsg: string | null = null;
  let cmdRunAttempts = 0;
  let cmdStepsWalked = 0;
  let cmdRotationsUsed = 0;
  let cmdStepMode = false;
  let cmdStepPendingTimer: number | null = null;
  let cmdPausePreview = false;

  const isSurpriseUnlocked = (diff: DifficultyLevel): boolean =>
    completedByDiff[diff].size >= 4;

  const clearSurpriseTimers = () => {
    if (surpriseUnlockTimer !== null) {
      window.clearTimeout(surpriseUnlockTimer);
      surpriseUnlockTimer = null;
    }
    if (pathRecallTimer !== null) {
      window.clearTimeout(pathRecallTimer);
      pathRecallTimer = null;
    }
    if (pathRevealTimer !== null) {
      window.clearTimeout(pathRevealTimer);
      pathRevealTimer = null;
    }
    if (cmdStepPendingTimer !== null) {
      window.clearTimeout(cmdStepPendingTimer);
      cmdStepPendingTimer = null;
    }
  };

  const resetSurpriseVisuals = () => {
    kupScene.setPedestalCoverMode('normal');
    kupScene.setFogOfWar(false, null, null, new Set(), 1);
    kupScene.setPathGlow([], 0);
    previewBar.hidden = true;
    surpriseIntroEl.hidden = true;
    cmdPanel.hidden = true;
    root.classList.remove('is-cmd-layout');
  };

  const clearTimers = () => {
    if (transientTimer !== null) {
      window.clearTimeout(transientTimer);
      transientTimer = null;
    }
    if (sealCollectTimer !== null) {
      window.clearTimeout(sealCollectTimer);
      sealCollectTimer = null;
    }
  };

  const setTransientBubble = (msg: string, durationMs = 2800) => {
    transientMsg = msg;
    if (transientTimer !== null) window.clearTimeout(transientTimer);
    transientTimer = window.setTimeout(() => {
      transientMsg = null;
      transientTimer = null;
      updateHud();
    }, durationMs);
    updateHud();
  };

  const getNextTargetSeal = (): SealId | null => {
    const lvl = currentMission.level;
    const collectedSet = new Set(collectedSeals);
    if (lvl.orderedCollection) {
      for (const sid of lvl.targetSeals) {
        if (!collectedSet.has(sid)) return sid;
      }
      return null;
    }
    for (const sid of lvl.targetSeals) {
      if (!collectedSet.has(sid)) return sid;
    }
    return null;
  };

  /** Single authoritative source of truth for BOTH top HUD SVGs & 3D cube seal pedestals */
  const computeSealStatuses = (): Record<SealId, SealStatus> => {
    const statuses: Record<SealId, SealStatus> = {
      star: 'INACTIVE',
      moon: 'INACTIVE',
      drop: 'INACTIVE',
      flame: 'INACTIVE',
      leaf: 'INACTIVE',
      crystal: 'INACTIVE'
    };
    const lvl = currentMission.level;
    const collectedSet = new Set(collectedSeals);
    const nextOrdered = lvl.orderedCollection ? getNextTargetSeal() : null;

    for (const sid of lvl.targetSeals) {
      if (collectedSet.has(sid)) {
        statuses[sid] = 'COLLECTED';
      } else if (lvl.orderedCollection) {
        statuses[sid] = sid === nextOrdered ? 'ACTIVE' : 'LOCKED';
      } else {
        statuses[sid] = 'ACTIVE';
      }
    }
    return statuses;
  };

  const getRemainingMinRots = (): number =>
    computeRemainingMinRotations(
      currentMission.maze.faces,
      currentMission.maze.gridSize,
      currentMission.maze.edgeConnections,
      currentMission.maze.sealPositions,
      { faceId: activeFace, row: explorerCoord.row, col: explorerCoord.col },
      currentMission.level.targetSeals,
      currentMission.level.orderedCollection,
      collectedSeals
    );

  const getRemainingHints = (): number => {
    const limit = DIFFICULTY_CONFIG[difficulty].hintLimit;
    return Number.isFinite(limit) ? Math.max(0, limit - hintsUsed) : Infinity;
  };

  const getRemainingInspections = (): number => {
    const limit = DIFFICULTY_CONFIG[difficulty].inspectionLimit;
    return Number.isFinite(limit) ? Math.max(0, limit - inspectionCount) : Infinity;
  };

  const setMascotMood = (mood: 'thinking' | 'happy' | 'excited' | 'faint') => {
    const map = {
      thinking: '03_dusunen',
      excited: '04_heyecanlanan',
      happy: '06_gulen',
      faint: '08_bayilmis'
    } as const;
    const src = getMascotSrc(5, map[mood]);
    if (mascotImg.getAttribute('src') !== src) {
      mascotImg.src = src;
    }
  };

  const getBubbleMessage = (): string => {
    if (activeSurprise && surprisePhase === 'SURPRISE_COMPLETED') {
      if (activeSurprise.mode === 'EASY_SURPRISE_MISSING_SEAL') {
        return 'Kayıp mührü buldun! Altı mühür yeniden bir arada.';
      }
      if (activeSurprise.mode === 'MEDIUM_SURPRISE_INVISIBLE_PATH') {
        return 'Görünmeyen yolu keşfettin! İki mührü de başarıyla topladın.';
      }
      return 'Harika bir algoritma oluşturdun! Komutların kâşifi bütün mühürlere ulaştırdı.';
    }
    if (activeSurprise && surprisePhase === 'SURPRISE_INTRO') {
      return 'Hazır olduğunda Başla düğmesine bas!';
    }
    if (activeSurprise && surprisePhase === 'COMMAND_RUNNING') {
      return 'Komutların çalışıyor...';
    }
    if (activeSurprise && surprisePhase === 'COMMAND_PAUSED') {
      return 'Adım tamamlandı. Devam için Adım Adım\'a bas.';
    }
    if (activeSurprise && surprisePhase === 'MEMORY_PREVIEW') {
      return missingTourIsRecall
        ? 'Mühürlerin yerini hızlıca hatırla!'
        : 'Mühürlerin yerlerini aklında tut!';
    }
    if (activeSurprise && surprisePhase === 'MISSING_SEAL_HIDING') {
      return 'Dikkatli bak... Bir mühür kayboldu!';
    }
    if (activeSurprise && surprisePhase === 'MISSING_SEAL_SELECTION') {
      return 'Bir mühür kayboldu! Hangisi?';
    }
    if (activeSurprise && surprisePhase === 'PATH_PREVIEW') {
      return 'Işıklı yolu dikkatlice izle!';
    }
    if (activeSurprise && surprisePhase === 'COMMAND_ERROR' && cmdErrorMsg) {
      return cmdErrorMsg;
    }
    if (activeSurprise && surprisePhase === 'COMMAND_EDITING' && !transientMsg) {
      return 'Komutlarını sırala ve Çalıştır düğmesine bas!';
    }
    if (gameState === 'LEVEL_COMPLETED') {
      return surpriseJustUnlocked
        ? 'Harika! Sürpriz bölümün açıldı!'
        : currentLevelIdx >= 3
          ? MSG_ALL_NORMAL_DONE
          : MSG_LEVEL_DONE;
    }
    if (gameState === 'LEVEL_FAILED') {
      return MSG_LEVEL_FAIL;
    }
    if (transientMsg) return transientMsg;
    if (!hasStarted && !activeSurprise) return MSG_START;
    if (gameState === 'INSPECTING') {
      return 'Küpü sürükleyerek incele. Bitince "Dön"e dokun.';
    }
    if (activeSurprise?.mode === 'EASY_SURPRISE_MISSING_SEAL') {
      return 'Doğru! Şimdi kayıp mührün yerini bul.';
    }
    if (activeSurprise?.mode === 'MEDIUM_SURPRISE_INVISIBLE_PATH') {
      const nextS = getNextTargetSeal();
      return nextS
        ? `Sıradaki hedef: ${SEAL_LABELS_TR[nextS]} mührüne ulaş.`
        : currentMission.level.prompt;
    }
    return currentMission.level.prompt;
  };

  const getAdjacentWalkable = (faceId: FaceId, coord: GridCoord): GridCoord[] => {
    const out: GridCoord[] = [];
    for (const d of ALL_DIRS) {
      const delta = dirToDelta(d);
      const nc = coord.col + delta.col;
      const nr = coord.row + delta.row;
      if (isCellWalkable(currentMission, faceId, nc, nr)) {
        out.push({ col: nc, row: nr });
      }
    }
    return out;
  };

  const renderLevelTrack = () => {
    const normalCount = 4;
    const statuses: LevelStatus[] = [];
    for (let i = 0; i < normalCount; i++) {
      if (completedByDiff[difficulty].has(i)) statuses.push('completed');
      else if (i <= unlockedByDiff[difficulty]) statuses.push('active');
      else statuses.push('locked');
    }
    statuses.push('surprise');
    gemTrack.innerHTML = renderKupGemTrack(
      statuses,
      activeSurprise ? 4 : currentLevelIdx,
      isSurpriseUnlocked(difficulty),
      surpriseJustUnlocked
    );
  };

  const recordVisitedCell = (faceId: FaceId, coord: GridCoord) => {
    const key = `${faceId}:${coord.row}:${coord.col}`;
    if (!visitedCellKeys.has(key)) {
      visitedCellKeys.add(key);
    }
    const last = playerTakenCells[playerTakenCells.length - 1];
    if (!last || last.faceId !== faceId || last.col !== coord.col || last.row !== coord.row) {
      playerTakenCells.push({ faceId, col: coord.col, row: coord.row });
    }
  };

  const renderSurpriseCommandPanel = () => {
    if (!activeSurprise || activeSurprise.mode !== 'HARD_SURPRISE_PLAN_AND_RUN') {
      cmdPanel.hidden = true;
      root.classList.remove('is-cmd-layout');
      return;
    }
    const showPanel =
      surprisePhase !== 'SURPRISE_INTRO' && surprisePhase !== 'SURPRISE_COMPLETED';
    cmdPanel.hidden = !showPanel;
    root.classList.toggle('is-cmd-layout', showPanel);
    if (!showPanel) return;

    cmdPanel.innerHTML = renderCommandPanel({
      blocks: cmdBlocks,
      selectedIdx: cmdSelectedIdx,
      activeBlockIdx: cmdActiveBlockIdx,
      activeRepeatIdx: cmdActiveRepeatIdx,
      activeRepeatTotal: cmdActiveRepeatTotal,
      completedBlocks: cmdCompletedBlocks,
      errorBlockIdx: cmdErrorBlockIdx,
      errorMsg: cmdErrorMsg,
      isRunning: surprisePhase === 'COMMAND_RUNNING',
      isPaused: surprisePhase === 'COMMAND_PAUSED',
      canUndo: cmdUndoStack.length > 0,
      maxBlocks: activeSurprise.maxCommandBlocks
    });
    // Auto-scroll active command into view during execution
    if (cmdActiveBlockIdx !== null) {
      const actEl = cmdPanel.querySelector<HTMLElement>('.kup-cmd-row.is-active');
      actEl?.scrollIntoView({ block: 'nearest' });
    }
  };

  const renderStarIcons = (stars: 1 | 2 | 3) =>
    `<div class="kup-stars-row" aria-label="${stars} / 3 yıldız">${[1, 2, 3]
      .map(
        (n) =>
          `<svg class="kup-star-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.3l-5.8 3.1 1.1-6.5-4.7-4.6 6.5-.9L12 2.5z" fill="${
            n <= stars ? '#FACC15' : '#E2E8F0'
          }" stroke="${n <= stars ? '#A16207' : '#94A3B8'}" stroke-width="1.6" stroke-linejoin="round"/></svg>`
      )
      .join('')}</div>`;

  const updateHud = () => {
    const maxTurns = currentMission.allowedRotations;
    const isLastTurn = !unlimitedTurns && turnsLeft === 1 && gameState === 'PLAYING' && !activeSurprise;
    turnsRow.classList.toggle('kup-last-turn-warn', isLastTurn);
    turnsRow.innerHTML = Array.from({ length: maxTurns }, (_, i) => {
      const spent = !unlimitedTurns && i >= turnsLeft;
      return `<span class="kup-turn-pill ${spent ? 'is-spent' : ''}" aria-hidden="true"></span>`;
    }).join('');
    turnsRow.setAttribute(
      'aria-label',
      unlimitedTurns ? 'Sınırsız dönüş (test modu)' : `Kalan dönüş: ${turnsLeft} / ${maxTurns}`
    );

    // Sync top seals HUD from single source of truth
    const sealStatuses = computeSealStatuses();
    const isMissingMode = activeSurprise?.mode === 'EASY_SURPRISE_MISSING_SEAL';
    const hideId =
      (currentMission.level.hideTargetIdentity ||
        (isMissingMode &&
          surprisePhase !== 'SURPRISE_COMPLETED' &&
          surprisePhase !== 'MEMORY_PREVIEW')) &&
      gameState !== 'LEVEL_COMPLETED' &&
      collectedSeals.length < currentMission.level.targetSeals.length;
    sealsRow.innerHTML = SEAL_ORDER.map((s) =>
      renderHudSealSvg(
        s.id,
        isMissingMode && surprisePhase !== 'SURPRISE_COMPLETED' ? 'INACTIVE' : sealStatuses[s.id],
        hideId && currentMission.level.targetSeals.includes(s.id)
      )
    ).join('');

    // Cloud bubble text, color & action buttons
    const isWin = gameState === 'LEVEL_COMPLETED' || surprisePhase === 'SURPRISE_COMPLETED';
    cloudEl.classList.toggle('is-win', isWin);
    cloudEl.classList.toggle('is-fail', gameState === 'LEVEL_FAILED' || surprisePhase === 'COMMAND_ERROR');
    bubbleEl.textContent = getBubbleMessage();

    if (activeSurprise && surprisePhase === 'SURPRISE_COMPLETED') {
      setMascotMood('happy');
      bubbleActionsEl.hidden = false;
      let statsLine = '';
      if (activeSurprise.mode === 'EASY_SURPRISE_MISSING_SEAL') {
        statsLine = `<div class="kup-win-stats">Mühür: ${SEAL_LABELS_TR[activeSurprise.missingSeal]} · Hatırlatma: ${missingRecallsUsed} · Kaide: ${missingCheckedCount}</div>`;
      } else if (activeSurprise.mode === 'MEDIUM_SURPRISE_INVISIBLE_PATH') {
        const usedRots = Math.max(0, currentMission.allowedRotations - turnsLeft);
        statsLine = `<div class="kup-win-stats">Mühür: ${collectedSeals.length}/${currentMission.level.targetSeals.length} · Hatırlatma: ${pathRecallsUsed} · Dönüş: ${usedRots}</div>`;
      } else {
        statsLine = `<div class="kup-win-stats">${cmdBlocks.length} komut · ${cmdStepsWalked} adım · ${cmdRotationsUsed} dönüş · ${cmdRunAttempts} deneme</div>`;
      }
      bubbleActionsEl.innerHTML = `
        ${statsLine}
        <button type="button" class="kup-bubble-btn is-primary" data-s-play-again>${
          activeSurprise.mode === 'HARD_SURPRISE_PLAN_AND_RUN' ? 'Daha Az Komutla Dene' : 'Tekrar Oyna'
        }</button>
        <button type="button" class="kup-bubble-btn" data-go-diff-btn>Zorluk Seç</button>
        <button type="button" class="kup-bubble-btn" data-go-menu-btn>Ana Menü</button>
      `;
    } else if (gameState === 'LEVEL_COMPLETED') {
      setMascotMood('happy');
      bubbleActionsEl.hidden = false;
      const usedRot = Math.max(0, currentMission.allowedRotations - turnsLeft);
      const stars = computeLevelStars(usedRot, currentMission.solve.minimumRotations, hintsUsed);
      const summaryLine = `<div class="kup-win-stats">Mühür: ${collectedSeals.length}/${currentMission.level.targetSeals.length} · Dönüş: ${usedRot}/${currentMission.allowedRotations} · İpucu: ${hintsUsed}</div>`;
      if (currentLevelIdx < 3) {
        bubbleActionsEl.innerHTML = `
          ${renderStarIcons(stars)}
          ${summaryLine}
          <button type="button" class="kup-bubble-btn" data-replay-btn>Tekrar Oyna</button>
          <button type="button" class="kup-bubble-btn is-primary" data-next-level-btn>Sonraki Bölüm</button>
        `;
      } else {
        bubbleActionsEl.innerHTML = `
          ${renderStarIcons(stars)}
          ${summaryLine}
          <button type="button" class="kup-bubble-btn" data-replay-btn>Tekrar Oyna</button>
          ${
            isSurpriseUnlocked(difficulty)
              ? `<button type="button" class="kup-bubble-btn is-primary" data-open-surprise-btn>Sürpriz Bölüme Geç</button>`
              : `<button type="button" class="kup-bubble-btn is-primary" data-go-diff-btn>Zorluk Seç</button>`
          }
          <button type="button" class="kup-bubble-btn" data-go-menu-btn>Ana Menü</button>
        `;
      }
    } else if (gameState === 'LEVEL_FAILED') {
      setMascotMood('faint');
      bubbleActionsEl.hidden = false;
      bubbleActionsEl.innerHTML = `
        <button type="button" class="kup-bubble-btn is-primary" data-replay-btn>Yeniden Dene</button>
        <button type="button" class="kup-bubble-btn" data-open-help-btn>Yönerge</button>
        <button type="button" class="kup-bubble-btn" data-go-menu-btn>Ana Menü</button>
      `;
    } else {
      setMascotMood(gameState === 'COLLECTING_SEAL' ? 'excited' : 'thinking');
      bubbleActionsEl.hidden = true;
      bubbleActionsEl.innerHTML = '';
    }

    // Hint / Recall badge
    const remHints =
      activeSurprise?.mode === 'EASY_SURPRISE_MISSING_SEAL'
        ? Math.max(0, activeSurprise.recallLimit - missingRecallsUsed)
        : activeSurprise?.mode === 'MEDIUM_SURPRISE_INVISIBLE_PATH'
          ? Math.max(0, activeSurprise.recallLimit - pathRecallsUsed)
          : getRemainingHints();
    if (Number.isFinite(remHints)) {
      hintBadge.hidden = false;
      hintBadge.textContent = String(remHints);
      hintBtn.disabled = remHints <= 0;
    } else {
      hintBadge.hidden = true;
      hintBtn.disabled = false;
    }
    hintBtn.title =
      activeSurprise?.mode === 'EASY_SURPRISE_MISSING_SEAL'
        ? 'Mühürleri tekrar hatırla (5 sn)'
        : activeSurprise?.mode === 'MEDIUM_SURPRISE_INVISIBLE_PATH'
          ? 'Yolu hatırla'
          : 'İpucu al';

    // Inspect button & badge (UNLIMITED in Planla ve Çalıştır!)
    const remInsp =
      activeSurprise?.mode === 'HARD_SURPRISE_PLAN_AND_RUN'
        ? Infinity
        : getRemainingInspections();
    const isInspecting = gameState === 'INSPECTING';
    inspectBtn.classList.toggle('is-active', isInspecting);
    inspectBtn.setAttribute('aria-pressed', String(isInspecting));
    const btnLabel = inspectBtn.querySelector('span');
    if (btnLabel) btnLabel.textContent = isInspecting ? 'Dön' : 'Küpü İncele';
    if (Number.isFinite(remInsp)) {
      inspectBadge.hidden = false;
      inspectBadge.textContent = String(remInsp);
      inspectBtn.disabled = !isInspecting && remInsp <= 0;
    } else {
      inspectBadge.hidden = true;
      inspectBtn.disabled = false;
    }

    // Surprise intro card
    if (activeSurprise && surprisePhase === 'SURPRISE_INTRO') {
      surpriseIntroEl.hidden = false;
      surpriseIntroEl.innerHTML = renderSurpriseIntroCard(activeSurprise.mode);
    } else {
      surpriseIntroEl.hidden = true;
      surpriseIntroEl.innerHTML = '';
    }

    // Quiz / Missing Seal Selection card
    if (
      activeSurprise?.mode === 'EASY_SURPRISE_MISSING_SEAL' &&
      surprisePhase === 'MISSING_SEAL_SELECTION'
    ) {
      quizCard.hidden = false;
      quizCard.innerHTML = renderMissingSealQuizCard(
        activeSurprise.quizOptions,
        missingWrongPicked,
        missingShakingId,
        missingWrongCount >= 2,
        'Mühürlerin yerini hatırlamak için sol üstteki ampule dokunabilirsin.'
      );
    } else if (activeQuestion && (gameState === 'QUESTION_ACTIVE' || gameState === 'QUESTION_FEEDBACK')) {
      quizCard.hidden = false;
      quizCard.innerHTML = renderQuizCardContent(activeQuestion, quizFeedback);
    } else {
      quizCard.hidden = true;
      quizCard.innerHTML = '';
    }

    renderSurpriseCommandPanel();
    renderLevelTrack();

    const portalDir = getPortalDirAt(currentMission, activeFace, explorerCoord);
    root.dataset.kupDifficulty = difficulty;
    root.dataset.kupLevel = currentMission.level.id;
    root.dataset.kupState = gameState;
    root.dataset.kupSurprise = activeSurprise?.mode ?? '';
    root.dataset.kupSurprisePhase = surprisePhase ?? '';
    root.dataset.kupSeed = String(currentMission.maze.seed);
    root.dataset.kupSig = currentMission.maze.signature;
    root.dataset.kupFallback = String(currentMission.usedFallback);
    root.dataset.kupMinRot = String(currentMission.solve.minimumRotations);
    root.dataset.kupMinWalk = String(currentMission.solve.minimumWalkingSteps);
    root.dataset.kupFace = activeFace;
    root.dataset.kupMode = cameraMode;
    root.dataset.kupPhase = phase;
    root.dataset.kupTurns = String(turnsLeft);
    root.dataset.kupCollected = collectedSeals.join(',');
    root.dataset.kupExplorer = `${explorerCoord.col},${explorerCoord.row}`;
    root.dataset.kupFacing = facingDir;
    root.dataset.kupStarted = String(hasStarted);
    root.dataset.kupGoal = String(isWin);
    root.dataset.kupPortal = portalDir ?? '';
    root.dataset.kupBubble = bubbleEl.textContent ?? '';
  };

  const buildSolutionSummary = (): string | null => {
    if (!showSolutionSummary) return null;
    const rotSteps = currentMission.solve.solutionPath
      .filter((s) => s.kind === 'ROTATE')
      .map((s) => `${s.from.faceId}.${s.dir}→${s.to.faceId}`)
      .join(', ');
    return `Sıra: [${currentMission.solve.solutionOrder.join(' → ')}] | Min dönüş: ${currentMission.solve.minimumRotations} | Adım: ${currentMission.solve.minimumWalkingSteps} | Geçişler: ${rotSteps || 'Aynı yüz'}`;
  };

  const updateDebugPanel = () => {
    if (!debugVisible) return;
    const stats = kupScene.getStats();
    const v = currentMission.maze.validationResult;
    const diffCfg = DIFFICULTY_CONFIG[difficulty];
    debugPanel.innerHTML = renderDebugPanelContent({
      seed: currentMission.maze.seed,
      generatorVersion: currentMission.maze.generatorVersion,
      gridSize: currentMission.maze.gridSize,
      activeFace,
      activeSeal: currentMission.maze.faces[activeFace].seal,
      targetFace: currentMission.maze.targetPosition.faceId,
      explorer: explorerCoord,
      facingDir,
      hasStarted,
      goalReached: gameState === 'LEVEL_COMPLETED',
      atPortalEdge: getPortalDirAt(currentMission, activeFace, explorerCoord),
      walkableCellCount: v.walkableCellCount,
      deadEndCount: v.deadEndCount,
      activeEdgeCount: v.activeEdgeCount,
      minimumRotations: currentMission.solve.minimumRotations,
      allowedRotations: currentMission.allowedRotations,
      minimumWalkingSteps: currentMission.solve.minimumWalkingSteps,
      generationTimeMs: currentMission.generationTimeMs,
      validationValid: v.valid,
      validationErrors: v.errors,
      attempts: currentMission.attempts,
      usedFallback: currentMission.usedFallback,
      cameraMode,
      phase,
      lastExitEdge,
      lastEntryEdge,
      lastTargetIndex,
      turnsLeft,
      maxTurns: currentMission.allowedRotations,
      unlimitedTurns,
      fps: currentFps,
      drawCalls: stats.drawCalls,
      triangles: stats.triangles,
      orientationKey: orientationKey(orientation),
      solutionSummary: buildSolutionSummary(),
      difficulty,
      levelId: currentMission.level.id,
      levelTitle: currentMission.level.title,
      missionType: currentMission.level.missionType,
      targetSeals: currentMission.level.targetSeals,
      collectedSeals,
      nextTargetSeal: getNextTargetSeal(),
      remainingMinRotations: getRemainingMinRots(),
      inspectionCount,
      inspectionLimit: diffCfg.inspectionLimit,
      remainingHints: getRemainingHints(),
      hintLimit: diffCfg.hintLimit,
      questionCount: questionsShownCount,
      correctAnswers: correctAnswersCount,
      gameState
    });
  };

  const applyCameraPose = (pose: CameraPose) => {
    kupScene.camera.position.copy(pose.pos);
    kupScene.camera.quaternion.copy(pose.quat);
    kupScene.camera.zoom = pose.zoom;
    kupScene.camera.updateProjectionMatrix();
  };

  const interpolateCamera = (a: CameraPose, b: CameraPose, t: number) => {
    const clamped = Math.max(0, Math.min(1, t));
    const eRot = easeInOutCubic(clamped);
    const eZoom = b.zoom < a.zoom ? easeOutCubic(clamped) : easeInCubic(clamped);
    kupScene.camera.position.lerpVectors(a.pos, b.pos, eRot);
    kupScene.camera.quaternion.slerpQuaternions(a.quat, b.quat, eRot);
    kupScene.camera.zoom = a.zoom + (b.zoom - a.zoom) * eZoom;
    kupScene.camera.updateProjectionMatrix();
  };

  const getSurfaceLift = (faceId: FaceId, coord: GridCoord): number => {
    const face = currentMission.maze.faces[faceId];
    const isSeal = coord.col === face.sealCoord.col && coord.row === face.sealCoord.row;
    return isSeal ? tileLift + KUP_CONFIG.geometry.pedestalHeight - 0.004 : tileLift;
  };

  const syncExplorerToCell = (walkPhase = 0, walkAmp = 0) => {
    const pos = new THREE.Vector3(
      ...cellToLocalPos(
        activeFace,
        explorerCoord.col,
        explorerCoord.row,
        getSurfaceLift(activeFace, explorerCoord),
        currentMission.maze.gridSize
      )
    );
    const normal = new THREE.Vector3(...FACE_BASES[activeFace].normal);
    const fwd = new THREE.Vector3(...getEdgeLocalVec(activeFace, facingDir));
    const faceUp = new THREE.Vector3(...FACE_BASES[activeFace].up);
    const billAmt = cameraMode === 'FACE' && gameState !== 'INSPECTING' ? 1 : 0;
    const poseAnim =
      gameState === 'LEVEL_COMPLETED' || surprisePhase === 'SURPRISE_COMPLETED'
        ? 'CELEBRATING'
        : animStateOverride;
    kupScene.setExplorerPose(
      pos,
      normal,
      fwd,
      walkPhase,
      walkAmp,
      billAmt,
      faceUp,
      facingDir,
      poseAnim,
      (performance.now() - startTimeMs) / 1000
    );
    kupScene.setShadowOpacity(cameraMode === 'OVERVIEW' || gameState === 'INSPECTING' ? 1 : 0);
  };

  const clearInputs = () => {
    heldDirs = [];
    queuedDir = null;
    corridorQueue = [];
    portalStopLockDir = null;
    isDraggingOrbit = false;
    dragStartPt = null;
  };

  /** Reset player, turns, collected seals, quizzes & camera while PRESERVING current seed! */
  const resetState = (preserveCommands = true) => {
    runToken += 1;
    clearTimers();
    clearSurpriseTimers();
    clearInputs();
    activeStep = null;
    activeTransition = null;
    camToggleStart = null;
    camToggleEnd = null;
    activeFace = currentMission.maze.startPosition.faceId;
    explorerCoord = {
      col: currentMission.maze.startPosition.col,
      row: currentMission.maze.startPosition.row
    };
    facingDir = KUP_CONFIG.startFacing;
    orientation = IDENTITY_ORIENTATION;
    cameraMode = activeSurprise?.mode === 'HARD_SURPRISE_PLAN_AND_RUN' ? 'OVERVIEW' : 'OVERVIEW';
    hasStarted = activeSurprise?.mode === 'HARD_SURPRISE_PLAN_AND_RUN';
    phase = 'IDLE';
    gameState = 'PLAYING';
    turnsLeft = currentMission.allowedRotations;
    collectedSeals = [];
    transientMsg = null;
    inspectionCount = 0;
    hintsUsed = 0;
    inspectAzOffset = 0;
    inspectElOffset = 0;
    triggeredQuestionIds = new Set();
    activeQuestion = null;
    quizFeedback = null;
    questionsShownCount = 0;
    correctAnswersCount = 0;
    quizReturnPose = null;
    pendingPostCollectQuiz = null;
    pendingFinishAfterCollect = false;
    faceRotationCount = 0;
    lastExitEdge = null;
    lastEntryEdge = null;
    lastTargetIndex = null;

    // Reset surprise-specific transient state
    missingTourElapsed = 0;
    missingTourIsRecall = false;
    missingWrongPicked = new Set();
    missingShakingId = null;
    missingWrongCount = 0;
    revealedPedestalFaces = new Set();
    missingRecallsUsed = 0;
    visitedCellKeys = new Set([`${activeFace}:${explorerCoord.row}:${explorerCoord.col}`]);
    playerTakenCells = [{ faceId: activeFace, col: explorerCoord.col, row: explorerCoord.row }];
    pathPreviewSteps = [];
    pathPreviewIdx = 0;
    pathPreviewTimer = 0;
    pathRecallGlowCells = [];
    pathRecallsUsed = 0;

    cmdExpandedQueue = [];
    cmdQueueIdx = 0;
    cmdActiveBlockIdx = null;
    cmdActiveRepeatIdx = null;
    cmdActiveRepeatTotal = null;
    cmdCompletedBlocks = 0;
    cmdErrorBlockIdx = null;
    cmdErrorMsg = null;
    cmdStepsWalked = 0;
    cmdRotationsUsed = 0;
    cmdStepMode = false;
    cmdPausePreview = false;

    if (!preserveCommands) {
      cmdBlocks = [];
      cmdUndoStack = [];
      cmdSelectedIdx = null;
      cmdRunAttempts = 0;
    }

    if (activeSurprise) {
      surprisePhase = 'SURPRISE_INTRO';
      previewBar.hidden = true;
      kupScene.setPedestalCoverMode('normal');
      kupScene.setFogOfWar(false, null, null, new Set(), 1);
      kupScene.setPathGlow([], 0);
    } else {
      surprisePhase = null;
      resetSurpriseVisuals();
    }

    lastActionAtMs = performance.now();
    idleNudgeShown = false;
    firstStepDone = false;
    lastPortalNotifyKey = '';
    missingCheckedCount = 0;
    animStateOverride = 'IDLE';
    feedback.reset();
    kupScene.clearGoalBurst();
    kupScene.updatePortalArrow(null, null, null, 0);
    kupScene.updateAdjacentHighlights(null, [], 0);
    kupScene.cubeGroup.quaternion.copy(orientationToQuat(orientation));
    applyCameraPose(buildOverviewPose());
    syncExplorerToCell(0, 0);
    syncDynamicHelpRules();
    updateHud();
    updateDebugPanel();
  };

  /** Softly reset world state for Planla ve Çalıştır WITHOUT wiping commands or leaving editor! */
  const resetWorldForCommandEdit = () => {
    runToken += 1;
    clearTimers();
    clearSurpriseTimers();
    clearInputs();
    activeStep = null;
    activeTransition = null;
    activeFace = currentMission.maze.startPosition.faceId;
    explorerCoord = {
      col: currentMission.maze.startPosition.col,
      row: currentMission.maze.startPosition.row
    };
    facingDir = KUP_CONFIG.startFacing;
    orientation = IDENTITY_ORIENTATION;
    cameraMode = 'OVERVIEW';
    phase = 'IDLE';
    gameState = 'PLAYING';
    turnsLeft = currentMission.allowedRotations;
    collectedSeals = [];
    cmdExpandedQueue = [];
    cmdQueueIdx = 0;
    cmdActiveBlockIdx = null;
    cmdActiveRepeatIdx = null;
    cmdActiveRepeatTotal = null;
    cmdCompletedBlocks = 0;
    cmdStepsWalked = 0;
    cmdRotationsUsed = 0;
    cmdStepMode = false;
    kupScene.clearGoalBurst();
    kupScene.cubeGroup.quaternion.copy(orientationToQuat(orientation));
    applyCameraPose(buildOverviewPose());
    syncExplorerToCell(0, 0);
    surprisePhase = 'COMMAND_EDITING';
    updateHud();
    updateDebugPanel();
  };

  const loadMission = (diff: DifficultyLevel, levelIdx: number, seed: number) => {
    activeSurprise = null;
    surprisePhase = null;
    resetSurpriseVisuals();
    difficulty = diff;
    const normalLevels = getNormalLevels(difficulty);
    currentLevelIdx = Math.max(0, Math.min(normalLevels.length - 1, levelIdx));
    const levelDef = normalLevels[currentLevelIdx];
    gameState = 'LEVEL_INITIALIZATION';
    currentMission = generateMission(levelDef, seed);
    showSolutionSummary = false;
    kupScene.rebuildMaze(
      currentMission.maze.faces,
      currentMission.maze.gridSize,
      currentMission.maze.edgeConnections
    );
    resetState(false);
  };

  /** Launch one of the 3 distinct Faz 5 surprise missions without duplicating WebGL/math! */
  const loadSurpriseMode = (diff: DifficultyLevel, seed: number, preserveCommands = false) => {
    difficulty = diff;
    gameState = 'LEVEL_INITIALIZATION';
    let sMission: AnySurpriseMission;
    if (diff === 'kolay') {
      sMission = generateMissingSealMission(seed);
    } else if (diff === 'orta') {
      sMission = generateInvisiblePathMission(seed);
    } else {
      sMission = generatePlanAndRunMission(seed);
    }
    activeSurprise = sMission;
    const surpriseLvlDef = LEVEL_DEFINITIONS[diff].find((l) => l.isSurprise) ?? LEVEL_DEFINITIONS[diff][4];
    const targetSeals: readonly SealId[] =
      sMission.mode === 'EASY_SURPRISE_MISSING_SEAL'
        ? [sMission.missingSeal]
        : sMission.targetSeals;
    currentMission = {
      level: {
        ...surpriseLvlDef,
        gridSize: sMission.maze.gridSize as 5 | 7 | 9 | 11 | 13,
        startFace: sMission.maze.startPosition.faceId,
        targetSeals,
        orderedCollection: sMission.mode !== 'EASY_SURPRISE_MISSING_SEAL',
        hideTargetIdentity: sMission.mode === 'EASY_SURPRISE_MISSING_SEAL'
      },
      maze: sMission.maze,
      solve: sMission.solve,
      allowedRotations: sMission.allowedRotations,
      questions: [],
      usedFallback: sMission.usedFallback,
      attempts: sMission.attempts,
      generationTimeMs: sMission.generationTimeMs
    };
    showSolutionSummary = false;
    kupScene.rebuildMaze(
      currentMission.maze.faces,
      currentMission.maze.gridSize,
      currentMission.maze.edgeConnections
    );
    resetState(preserveCommands);
  };

  const startMissingSealTour = (isRecall: boolean) => {
    if (!activeSurprise || activeSurprise.mode !== 'EASY_SURPRISE_MISSING_SEAL') return;
    missingTourIsRecall = isRecall;
    missingTourElapsed = 0;
    missingTourDuration = isRecall
      ? activeSurprise.recallDurationSec
      : prefersReducedMotion
        ? 6
        : activeSurprise.previewDurationSec;
    surprisePhase = 'MEMORY_PREVIEW';
    cameraMode = 'OVERVIEW';
    kupScene.setPedestalCoverMode('normal');
    previewLabel.textContent = isRecall ? 'Hatırlatma' : 'Mühürleri İncele';
    previewFill.style.width = '100%';
    previewBar.hidden = false;
    updateHud();
    updateDebugPanel();
  };

  const startInvisiblePathPreview = () => {
    if (!activeSurprise || activeSurprise.mode !== 'MEDIUM_SURPRISE_INVISIBLE_PATH') return;
    const cells: { faceId: FaceId; col: number; row: number }[] = [
      {
        faceId: currentMission.maze.startPosition.faceId,
        col: currentMission.maze.startPosition.col,
        row: currentMission.maze.startPosition.row
      }
    ];
    for (const st of activeSurprise.solutionPath) {
      cells.push({ faceId: st.to.faceId, col: st.to.col, row: st.to.row });
    }
    pathPreviewSteps = cells;
    pathPreviewIdx = 1;
    pathPreviewTimer = 0;
    surprisePhase = 'PATH_PREVIEW';
    cameraMode = 'OVERVIEW';
    kupScene.setFogOfWar(false, null, null, new Set(), 1);
    previewLabel.textContent = 'Işıklı Yol';
    previewFill.style.width = '100%';
    previewBar.hidden = false;
    applyCameraPose(buildOverviewPose());
    updateHud();
    updateDebugPanel();
  };

  const triggerInvisiblePathRecall = () => {
    if (!activeSurprise || activeSurprise.mode !== 'MEDIUM_SURPRISE_INVISIBLE_PATH') return;
    if (pathRecallsUsed >= activeSurprise.recallLimit) {
      setTransientBubble('Yolu hatırlama hakkın kalmadı.');
      return;
    }
    const sol = solveMission({
      faces: currentMission.maze.faces,
      gridSize: currentMission.maze.gridSize,
      edgeConnections: currentMission.maze.edgeConnections,
      sealPositions: currentMission.maze.sealPositions,
      start: { faceId: activeFace, row: explorerCoord.row, col: explorerCoord.col },
      targetSeals: activeSurprise.targetSeals,
      ordered: true,
      alreadyCollected: collectedSeals,
      allowedRotations: turnsLeft
    });
    if (!sol.reachable || !sol.withinBudget) {
      setTransientBubble('Bu rotayla kalan dönüşler yetmiyor.');
      return;
    }
    pathRecallsUsed += 1;
    const preview: { faceId: FaceId; col: number; row: number }[] = [
      { faceId: activeFace, col: explorerCoord.col, row: explorerCoord.row }
    ];
    let walkCnt = 0;
    for (const st of sol.solutionPath) {
      preview.push({ faceId: st.to.faceId, col: st.to.col, row: st.to.row });
      if (st.kind === 'WALK') walkCnt++;
      if (walkCnt >= 4 || st.kind === 'ROTATE') break;
    }
    pathRecallGlowCells = preview;
    if (pathRecallTimer !== null) window.clearTimeout(pathRecallTimer);
    pathRecallTimer = window.setTimeout(() => {
      pathRecallGlowCells = [];
      pathRecallTimer = null;
      kupScene.setPathGlow([], 0);
    }, 3200);
    context.audio.play('click');
    setTransientBubble('İşte sıradaki birkaç adım!', 2600);
    updateHud();
  };

  const finishSurpriseMode = () => {
    if (!activeSurprise) return;
    clearSurpriseTimers();
    clearInputs();
    surprisePhase = 'SURPRISE_COMPLETED';
    gameState = 'LEVEL_COMPLETED';
    previewBar.hidden = true;
    kupAudio.play('SURPRISE_COMPLETE');
    if (activeSurprise.mode === 'EASY_SURPRISE_MISSING_SEAL') {
      kupScene.setPedestalCoverMode('normal');
    } else if (activeSurprise.mode === 'MEDIUM_SURPRISE_INVISIBLE_PATH') {
      kupScene.setFogOfWar(false, null, null, new Set(), 1, true);
      kupScene.setPathGlow(playerTakenCells, 0);
      applyCameraPose(buildOverviewPose());
      cameraMode = 'OVERVIEW';
    }
    updateHud();
    updateDebugPanel();
  };

  const failCommandRun = (blockIdx: number, msg: string) => {
    clearSurpriseTimers();
    cmdErrorBlockIdx = blockIdx;
    cmdErrorMsg = msg;
    cmdSelectedIdx = blockIdx;
    cmdActiveBlockIdx = null;
    cmdActiveRepeatIdx = null;
    cmdActiveRepeatTotal = null;
    surprisePhase = 'COMMAND_ERROR';
    phase = 'IDLE';
    gameState = 'PLAYING';
    kupAudio.play('COMMAND_ERROR');
    updateHud();
    updateDebugPanel();
  };

  const runNextCommandStep = () => {
    if (
      !activeSurprise ||
      activeSurprise.mode !== 'HARD_SURPRISE_PLAN_AND_RUN' ||
      (surprisePhase !== 'COMMAND_RUNNING' && surprisePhase !== 'COMMAND_PAUSED')
    ) {
      return;
    }

    // Check immediate completion (ignore trailing unused commands!)
    if (currentMission.level.targetSeals.every((s) => collectedSeals.includes(s))) {
      finishSurpriseMode();
      return;
    }

    if (cmdQueueIdx >= cmdExpandedQueue.length) {
      const rem = currentMission.level.targetSeals.length - collectedSeals.length;
      failCommandRun(
        Math.max(0, cmdBlocks.length - 1),
        `Komutların bitti ama ${rem} mühür daha kaldı.`
      );
      return;
    }

    const step = cmdExpandedQueue[cmdQueueIdx];
    cmdActiveBlockIdx = step.blockIndex;
    cmdActiveRepeatIdx = step.repeatIndex;
    cmdActiveRepeatTotal = step.totalRepeats;
    cmdCompletedBlocks = step.blockIndex;
    updateHud();

    if (step.type === 'CHANGE_FACE') {
      const pDir = getPortalDirAt(currentMission, activeFace, explorerCoord);
      if (!pDir) {
        failCommandRun(step.blockIndex, `${step.blockIndex + 1}. komutta geçit yok. Yüz değiştiremezsin.`);
        return;
      }
      if (turnsLeft <= 0 && !unlimitedTurns) {
        failCommandRun(step.blockIndex, `${step.blockIndex + 1}. komutta dönüş hakkın kalmadı.`);
        return;
      }
      cmdQueueIdx += 1;
      cmdRotationsUsed += 1;
      triggerEdgeTransitionFromPortal(pDir);
      return;
    }

    // Screen-relative movement command
    const dir = step.type as Dir;
    const d = dirToDelta(dir);
    const nc = explorerCoord.col + d.col;
    const nr = explorerCoord.row + d.row;
    const N = currentMission.maze.gridSize;
    if (nc < 0 || nc >= N || nr < 0 || nr >= N) {
      failCommandRun(
        step.blockIndex,
        `${step.blockIndex + 1}. komutta yüz sınırına ulaştın. Geçitteysen "Yüz Değiştir" kullan.`
      );
      return;
    }
    if (!isCellWalkable(currentMission, activeFace, nc, nr)) {
      failCommandRun(step.blockIndex, `${step.blockIndex + 1}. komutta önüne bir boşluk çıktı.`);
      return;
    }

    cmdQueueIdx += 1;
    cmdStepsWalked += 1;
    startSingleStep(dir, false);
  };

  const startCommandRun = (singleStepMode: boolean) => {
    if (!activeSurprise || activeSurprise.mode !== 'HARD_SURPRISE_PLAN_AND_RUN') return;
    if (cmdBlocks.length === 0) return;

    // Resuming from paused step-by-step mode keeps current position!
    if (surprisePhase === 'COMMAND_PAUSED' && cmdQueueIdx < cmdExpandedQueue.length) {
      cmdStepMode = singleStepMode;
      surprisePhase = 'COMMAND_RUNNING';
      updateHud();
      runNextCommandStep();
      return;
    }

    // Fresh execution always starts cleanly from initial cube position & full turns!
    resetWorldForCommandEdit();
    cmdRunAttempts += 1;
    cmdExpandedQueue = expandCommandsToSteps(cmdBlocks);
    cmdQueueIdx = 0;
    cmdErrorBlockIdx = null;
    cmdErrorMsg = null;
    cmdStepMode = singleStepMode;
    cameraMode = 'FACE';
    applyCameraPose(buildFacePose(orientation, activeFace));
    syncExplorerToCell(0, 0);
    surprisePhase = 'COMMAND_RUNNING';
    kupAudio.play('COMMAND_EXECUTE');
    updateHud();
    cmdStepPendingTimer = window.setTimeout(() => {
      cmdStepPendingTimer = null;
      runNextCommandStep();
    }, 180);
  };

  const stopCommandRun = () => {
    clearSurpriseTimers();
    resetWorldForCommandEdit();
  };

  const startCameraTo = (nextMode: CameraMode, nextStateAfter: GameStateMode = 'PLAYING') => {
    if (phase !== 'IDLE') return;
    camToggleStart = {
      pos: kupScene.camera.position.clone(),
      quat: kupScene.camera.quaternion.clone(),
      zoom: kupScene.camera.zoom
    };
    camToggleEnd =
      nextMode === 'OVERVIEW'
        ? buildOverviewPose(inspectAzOffset, inspectElOffset)
        : buildFacePose(orientation, activeFace);
    cameraMode = nextMode;
    camToggleElapsed = 0;
    phase = 'CAMERA_TOGGLE';
    if (nextStateAfter === 'INSPECTING') {
      gameState = 'INSPECTING';
    } else if (gameState === 'INSPECTING') {
      gameState = 'PLAYING';
    }
    queuedDir = null;
    corridorQueue = [];
    updateHud();
    updateDebugPanel();
  };

  const enterGameFromOverview = () => {
    if (phase !== 'IDLE' || hasStarted) return;
    hasStarted = true;
    context.audio.play('click');
    startCameraTo('FACE', 'PLAYING');
  };

  /** Camera-only drag/swipe inspection mode (never alters real orientation, face or turns!) */
  const toggleInspection = () => {
    if (phase !== 'IDLE') return;
    if (
      gameState === 'QUESTION_ACTIVE' ||
      gameState === 'QUESTION_FEEDBACK' ||
      gameState === 'COLLECTING_SEAL' ||
      gameState === 'LEVEL_COMPLETED' ||
      gameState === 'LEVEL_FAILED'
    ) {
      return;
    }

    if (gameState === 'INSPECTING') {
      inspectAzOffset = 0;
      inspectElOffset = 0;
      hasStarted = true;
      startCameraTo('FACE', 'PLAYING');
      return;
    }

    const rem = getRemainingInspections();
    if (Number.isFinite(rem) && rem <= 0) {
      setTransientBubble('İnceleme hakkın kalmadı.');
      return;
    }

    inspectionCount += 1;
    inspectAzOffset = 0;
    inspectElOffset = 0;
    context.audio.play('click');
    startCameraTo('OVERVIEW', 'INSPECTING');
  };

  const toggleCameraMode = () => {
    if (phase !== 'IDLE') return;
    if (!hasStarted) {
      enterGameFromOverview();
      return;
    }
    toggleInspection();
  };

  /** Request a context-aware Buk hint (or recall in Missing Seal / Invisible Path!) */
  const requestHint = () => {
    if (activeSurprise?.mode === 'EASY_SURPRISE_MISSING_SEAL') {
      if (
        surprisePhase !== 'MISSING_SEAL_SELECTION' &&
        surprisePhase !== 'SEAL_SEARCH'
      ) {
        return;
      }
      if (missingRecallsUsed >= activeSurprise.recallLimit) {
        setTransientBubble('Hatırlatma hakkın kalmadı.');
        return;
      }
      missingRecallsUsed += 1;
      context.audio.play('click');
      startMissingSealTour(true);
      return;
    }
    if (activeSurprise?.mode === 'MEDIUM_SURPRISE_INVISIBLE_PATH') {
      if (surprisePhase !== 'HIDDEN_PATH_PLAYING') return;
      triggerInvisiblePathRecall();
      return;
    }
    if (activeSurprise?.mode === 'HARD_SURPRISE_PLAN_AND_RUN') {
      setTransientBubble('Küpü İncele ile yüzleri dolaşıp komutlarını adım adım kontrol et.', 3400);
      return;
    }
    if (
      gameState === 'QUESTION_ACTIVE' ||
      gameState === 'QUESTION_FEEDBACK' ||
      gameState === 'LEVEL_COMPLETED' ||
      gameState === 'LEVEL_FAILED'
    ) {
      return;
    }
    const rem = getRemainingHints();
    if (Number.isFinite(rem) && rem <= 0) {
      setTransientBubble('İpucu hakkın kalmadı.');
      return;
    }

    const hintSol = solveMission({
      faces: currentMission.maze.faces,
      gridSize: currentMission.maze.gridSize,
      edgeConnections: currentMission.maze.edgeConnections,
      sealPositions: currentMission.maze.sealPositions,
      start: { faceId: activeFace, row: explorerCoord.row, col: explorerCoord.col },
      targetSeals: currentMission.level.targetSeals,
      ordered: currentMission.level.orderedCollection,
      alreadyCollected: collectedSeals,
      allowedRotations: Infinity
    });
    const firstRot = hintSol.solutionPath.find((s) => s.kind === 'ROTATE')?.dir ?? null;

    const hintMsg = buildBukHint({
      level: currentMission.level,
      currentFace: activeFace,
      nextTargetSeal: getNextTargetSeal(),
      remainingMinRotations: getRemainingMinRots(),
      turnsLeft,
      hintIndex: hintsUsed,
      atClosedEdgeNearby: hasClosedEdgeAt(currentMission, activeFace, explorerCoord),
      onPortalCell: getPortalDirAt(currentMission, activeFace, explorerCoord) !== null,
      firstRotateDir: firstRot
    });
    hintsUsed += 1;
    lastActionAtMs = performance.now();
    kupAudio.play('HINT_OPEN');
    setTransientBubble(hintMsg, 4600);
    updateDebugPanel();
  };

  const openQuiz = (q: MentalRotationQuestion) => {
    if (triggeredQuestionIds.has(q.id)) return;
    triggeredQuestionIds.add(q.id);
    clearInputs();
    activeQuestion = q;
    quizFeedback = null;
    questionsShownCount += 1;
    quizReturnPose = {
      pos: kupScene.camera.position.clone(),
      quat: kupScene.camera.quaternion.clone(),
      zoom: kupScene.camera.zoom
    };
    gameState = 'QUESTION_ACTIVE';
    kupAudio.play('QUESTION_OPEN');
    updateHud();
    updateDebugPanel();
  };

  const finishLevel = () => {
    if (activeSurprise) {
      finishSurpriseMode();
      return;
    }
    const wasUnlocked = isSurpriseUnlocked(difficulty);
    completedByDiff[difficulty].add(currentLevelIdx);
    if (currentLevelIdx < 3 && unlockedByDiff[difficulty] < currentLevelIdx + 1) {
      unlockedByDiff[difficulty] = currentLevelIdx + 1;
    }
    if (!wasUnlocked && isSurpriseUnlocked(difficulty)) {
      surpriseJustUnlocked = true;
      kupAudio.play('SURPRISE_UNLOCK');
      if (surpriseUnlockTimer !== null) window.clearTimeout(surpriseUnlockTimer);
      surpriseUnlockTimer = window.setTimeout(() => {
        surpriseJustUnlocked = false;
        surpriseUnlockTimer = null;
        renderLevelTrack();
      }, 1500);
    } else {
      kupAudio.play('LEVEL_COMPLETE');
    }
    gameState = 'LEVEL_COMPLETED';
    clearInputs();
    updateHud();
    updateDebugPanel();
  };

  /** Check mid-level feasibility after rotation — never auto-fails at 0 turns if final seal is on current face! */
  const checkFeasibility = () => {
    if (unlimitedTurns || gameState === 'LEVEL_COMPLETED' || gameState === 'COLLECTING_SEAL') {
      return;
    }
    const remMin = getRemainingMinRots();
    if (remMin > turnsLeft) {
      gameState = 'LEVEL_FAILED';
      clearInputs();
      context.audio.play('click');
      updateHud();
      updateDebugPanel();
    }
  };

  const maybeTriggerScheduledQuiz = (onSealIdx: number | null): MentalRotationQuestion | null => {
    const qs = currentMission.questions;
    for (let i = 0; i < qs.length; i++) {
      const q = qs[i];
      if (triggeredQuestionIds.has(q.id)) continue;
      // Trigger first quiz after first rotation or first collected seal; second after second!
      if (i === 0 && (faceRotationCount >= 1 || (onSealIdx !== null && onSealIdx >= 0))) {
        return q;
      }
      if (i === 1 && (faceRotationCount >= 2 || (onSealIdx !== null && onSealIdx >= 1))) {
        return q;
      }
    }
    return null;
  };

  const checkSealArrival = (): boolean => {
    if (gameState === 'COLLECTING_SEAL' || gameState === 'LEVEL_COMPLETED') return false;
    if (activeSurprise && surprisePhase === 'SURPRISE_COMPLETED') return false;
    const face = currentMission.maze.faces[activeFace];
    if (explorerCoord.col !== face.sealCoord.col || explorerCoord.row !== face.sealCoord.row) {
      return false;
    }

    // Special Kayıp Mühür pedestal check!
    if (activeSurprise?.mode === 'EASY_SURPRISE_MISSING_SEAL') {
      if (surprisePhase !== 'SEAL_SEARCH') return false;
      if (activeFace === activeSurprise.missingFace) {
        missingCheckedCount += 1;
        kupScene.setPedestalCoverMode('normal');
        kupScene.triggerSealCollectAnim(activeFace, explorerCoord);
        collectedSeals = [activeSurprise.missingSeal];
        kupAudio.play('SURPRISE_COMPLETE');
        finishSurpriseMode();
        return true;
      }
      if (!revealedPedestalFaces.has(activeFace)) {
        missingCheckedCount += 1;
        revealedPedestalFaces = new Set([...revealedPedestalFaces, activeFace]);
        kupScene.setPedestalCoverMode('selective', null, revealedPedestalFaces);
        kupAudio.play('MEMORY_REVEAL');
        setTransientBubble(
          `Bu ${SEAL_LABELS_TR[face.seal]} mührü. Aradığımız burada değil!`,
          3000
        );
      }
      return false;
    }

    const sealHere = face.seal;
    const lvl = currentMission.level;
    if (!lvl.targetSeals.includes(sealHere)) {
      return false;
    }
    if (collectedSeals.includes(sealHere)) {
      return false;
    }

    // Wrong order check (NO penalty, NO turn loss, gentle Buk message!)
    if (lvl.orderedCollection) {
      const expected = getNextTargetSeal();
      if (expected && sealHere !== expected) {
        kupAudio.play('SEAL_LOCKED');
        setTransientBubble(feedback.pick('WRONG_ORDER'), 3000);
        return false;
      }
    }

    // Valid active seal collected! Play crisp 620ms animation while temporarily locking controls.
    corridorQueue = [];
    queuedDir = null;
    clearInputs();
    gameState = 'COLLECTING_SEAL';
    collectedSeals = [...collectedSeals, sealHere];
    kupScene.triggerSealCollectAnim(activeFace, explorerCoord);
    setTempAnimState('COLLECTING', COLLECT_ANIM_MS);
    kupAudio.play('SEAL_COLLECT');
    onGoalReached?.(sealHere, activeFace, { ...explorerCoord });

    const allDone = lvl.targetSeals.every((s) => collectedSeals.includes(s));
    pendingFinishAfterCollect = allDone;
    pendingPostCollectQuiz = !allDone ? maybeTriggerScheduledQuiz(collectedSeals.length - 1) : null;

    if (!allDone) {
      const nextS = getNextTargetSeal();
      if (nextS && !lvl.hideTargetIdentity) {
        setTransientBubble(
          `${SEAL_LABELS_TR[sealHere]} toplandı! Şimdi ${SEAL_LABELS_TR[nextS]} mührünü bul.`,
          2600
        );
      } else {
        setTransientBubble(`${SEAL_LABELS_TR[sealHere]} mührü toplandı!`, 2400);
      }
    }

    updateHud();
    updateDebugPanel();

    const tokenAtStart = runToken;
    sealCollectTimer = window.setTimeout(() => {
      if (disposed || tokenAtStart !== runToken) return;
      sealCollectTimer = null;
      if (pendingFinishAfterCollect) {
        pendingFinishAfterCollect = false;
        finishLevel();
      } else if (pendingPostCollectQuiz) {
        const q = pendingPostCollectQuiz;
        pendingPostCollectQuiz = null;
        openQuiz(q);
      } else {
        gameState = 'PLAYING';
        if (
          activeSurprise?.mode === 'HARD_SURPRISE_PLAN_AND_RUN' &&
          surprisePhase === 'COMMAND_RUNNING'
        ) {
          if (cmdStepMode) {
            surprisePhase = 'COMMAND_PAUSED';
          } else {
            cmdStepPendingTimer = window.setTimeout(() => {
              cmdStepPendingTimer = null;
              runNextCommandStep();
            }, 140);
          }
        } else {
          checkFeasibility();
        }
        updateHud();
        updateDebugPanel();
      }
    }, COLLECT_ANIM_MS);

    return true;
  };

  const isPlayerControlAllowed = (): boolean =>
    phase === 'IDLE' && gameState === 'PLAYING';

  const startSingleStep = (dir: Dir, fromCorridor: boolean): boolean => {
    const d = dirToDelta(dir);
    const nextCoord: GridCoord = { col: explorerCoord.col + d.col, row: explorerCoord.row + d.row };
    facingDir = dir;

    if (!isCellWalkable(currentMission, activeFace, nextCoord.col, nextCoord.row)) {
      setTempAnimState('BLOCKED', 240);
      kupAudio.play('PLAYER_BLOCKED');
      syncExplorerToCell(0, 0);
      return false;
    }

    lastActionAtMs = performance.now();
    idleNudgeShown = false;
    kupAudio.play('PLAYER_STEP');
    activeStep = {
      from: { ...explorerCoord },
      to: nextCoord,
      dir,
      elapsed: 0,
      duration: KUP_CONFIG.timing.stepDuration,
      fromCorridor
    };
    phase = 'WALKING_STEP';
    gameState = 'WALKING';
    updateHud();
    updateDebugPanel();
    return true;
  };

  const triggerEdgeTransitionFromPortal = (dir: Dir) => {
    if (!isPlayerControlAllowed() || !hasStarted) return;
    const portalDir = getPortalDirAt(currentMission, activeFace, explorerCoord);
    if (portalDir !== dir) return;

    if (turnsLeft <= 0 && !unlimitedTurns) {
      setTransientBubble('Dönüş hakkın kalmadı.');
      return;
    }

    const N = currentMission.maze.gridSize;
    const portalIdx = coordToEdgeIndex(explorerCoord, dir);
    const portal = computePortalMapping(activeFace, dir, portalIdx, N);
    const destCoord = edgeIndexToCoord(portal.toEdge, portal.toIndex, N);
    const roll = computeWorldRollAxis(orientation, activeFace, dir);
    const endOri = rotateOrientation90(orientation, roll.axis, roll.sign);

    clearInputs();
    lastExitEdge = dir;
    lastEntryEdge = portal.toEdge;
    lastTargetIndex = portal.toIndex;
    facingDir = dir;

    const currentPose: CameraPose = {
      pos: kupScene.camera.position.clone(),
      quat: kupScene.camera.quaternion.clone(),
      zoom: kupScene.camera.zoom
    };

    activeTransition = {
      token: runToken,
      portal,
      fromFace: activeFace,
      fromDir: dir,
      fromCoord: { ...explorerCoord },
      destCoord,
      endOri,
      startQuat: orientationToQuat(orientation),
      endQuat: orientationToQuat(endOri),
      rollAxis: roll.axis,
      rollSign: roll.sign,
      skipZoomOut: cameraMode === 'OVERVIEW',
      elapsed: 0,
      fromPose: currentPose,
      overviewPose: buildOverviewPose(),
      toPose: buildFacePose(endOri, portal.toFace),
      camFrom: currentPose,
      camTo: buildOverviewPose()
    };

    phase = 'APPROACH';
    gameState = 'ROTATING';
    lastActionAtMs = performance.now();
    idleNudgeShown = false;
    kupAudio.play('CUBE_ROTATE');
    updateHud();
    updateDebugPanel();
  };

  const handleMoveIntent = (dir: Dir, isFreshPress: boolean) => {
    // Manual movement blocked during surprise intros, previews, quiz, or Planla ve Çalıştır!
    if (
      activeSurprise &&
      (surprisePhase === 'SURPRISE_INTRO' ||
        surprisePhase === 'MEMORY_PREVIEW' ||
        surprisePhase === 'MISSING_SEAL_HIDING' ||
        surprisePhase === 'MISSING_SEAL_SELECTION' ||
        surprisePhase === 'PATH_PREVIEW' ||
        surprisePhase === 'PATH_REVEAL' ||
        surprisePhase === 'SURPRISE_COMPLETED' ||
        activeSurprise.mode === 'HARD_SURPRISE_PLAN_AND_RUN')
    ) {
      return;
    }
    if (
      gameState === 'QUESTION_ACTIVE' ||
      gameState === 'QUESTION_FEEDBACK' ||
      gameState === 'COLLECTING_SEAL' ||
      gameState === 'LEVEL_COMPLETED' ||
      gameState === 'LEVEL_FAILED' ||
      gameState === 'INSPECTING'
    ) {
      return;
    }
    if (!hasStarted) {
      if (isFreshPress) enterGameFromOverview();
      return;
    }
    if (cameraMode !== 'FACE') {
      if (isFreshPress) startCameraTo('FACE', 'PLAYING');
      return;
    }
    if (phase === 'WALKING_STEP') {
      corridorQueue = [];
      if (isFreshPress) queuedDir = dir;
      return;
    }
    if (!isPlayerControlAllowed()) return;

    corridorQueue = [];
    const d = dirToDelta(dir);
    const nextCol = explorerCoord.col + d.col;
    const nextRow = explorerCoord.row + d.row;

    if (isCellWalkable(currentMission, activeFace, nextCol, nextRow)) {
      portalStopLockDir = null;
      startSingleStep(dir, false);
      return;
    }

    const portalDir = getPortalDirAt(currentMission, activeFace, explorerCoord);
    if (portalDir === dir) {
      if (!isFreshPress || portalStopLockDir === dir) return;
      triggerEdgeTransitionFromPortal(dir);
    } else {
      facingDir = dir;
      syncExplorerToCell(0, 0);
      updateHud();
    }
  };

  const handleTileTap = (col: number, row: number) => {
    if (
      activeSurprise &&
      (activeSurprise.mode === 'HARD_SURPRISE_PLAN_AND_RUN' ||
        surprisePhase === 'SURPRISE_INTRO' ||
        surprisePhase === 'MEMORY_PREVIEW' ||
        surprisePhase === 'MISSING_SEAL_HIDING' ||
        surprisePhase === 'MISSING_SEAL_SELECTION' ||
        surprisePhase === 'PATH_PREVIEW' ||
        surprisePhase === 'PATH_REVEAL' ||
        surprisePhase === 'SURPRISE_COMPLETED')
    ) {
      return;
    }
    if (!hasStarted) {
      enterGameFromOverview();
      return;
    }
    if (gameState !== 'PLAYING' && gameState !== 'WALKING') return;
    if (cameraMode !== 'FACE') {
      startCameraTo('FACE', 'PLAYING');
      return;
    }
    if (col === explorerCoord.col && row === explorerCoord.row) return;

    const dc = col - explorerCoord.col;
    const dr = row - explorerCoord.row;
    if (dc !== 0 && dr !== 0) return;

    // Görünmeyen Yol: restrict tap movement strictly to visible adjacent cells (Manhattan dist 1)!
    if (
      activeSurprise?.mode === 'MEDIUM_SURPRISE_INVISIBLE_PATH' &&
      surprisePhase === 'HIDDEN_PATH_PLAYING' &&
      Math.abs(dc) + Math.abs(dr) > 1
    ) {
      return;
    }

    const dir: Dir = dc > 0 ? 'RIGHT' : dc < 0 ? 'LEFT' : dr > 0 ? 'DOWN' : 'UP';
    const dist = Math.abs(dc) + Math.abs(dr);
    const delta = dirToDelta(dir);

    const steps: Dir[] = [];
    for (let i = 1; i <= dist; i++) {
      const cc = explorerCoord.col + delta.col * i;
      const rr = explorerCoord.row + delta.row * i;
      if (!isCellWalkable(currentMission, activeFace, cc, rr)) return;
      steps.push(dir);
    }
    if (steps.length === 0) return;

    if (phase === 'WALKING_STEP') {
      corridorQueue = [];
      queuedDir = dir;
      return;
    }
    if (!isPlayerControlAllowed()) return;

    portalStopLockDir = null;
    corridorQueue = steps.slice(1);
    startSingleStep(steps[0], steps.length > 1 || dist > 1);
  };

  const finishActiveStep = () => {
    if (!activeStep) return;
    const steppedDir = activeStep.dir;
    const wasCorridor = activeStep.fromCorridor;
    explorerCoord = { ...activeStep.to };
    facingDir = steppedDir;
    activeStep = null;
    phase = 'IDLE';
    gameState = 'PLAYING';
    recordVisitedCell(activeFace, explorerCoord);
    syncExplorerToCell(0, 0);

    if (!firstStepDone && !activeSurprise) {
      firstStepDone = true;
      setTransientBubble(feedback.pick('FIRST_STEP'), 2000);
    }

    const portalDir = getPortalDirAt(currentMission, activeFace, explorerCoord);
    const pKey = portalDir ? `${activeFace}:${explorerCoord.row}:${explorerCoord.col}` : '';
    if (portalDir && pKey !== lastPortalNotifyKey && !activeSurprise) {
      lastPortalNotifyKey = pKey;
      kupAudio.play('PORTAL_READY');
      setTransientBubble(feedback.pick('PORTAL_READY'), 2200);
    } else if (!portalDir) {
      lastPortalNotifyKey = '';
    }
    if (portalDir && heldDirs.includes(portalDir)) {
      portalStopLockDir = portalDir;
    }

    const hitSeal = checkSealArrival();
    updateHud();
    updateDebugPanel();
    if (hitSeal) return;

    // Planla ve Çalıştır command execution continuation!
    if (activeSurprise?.mode === 'HARD_SURPRISE_PLAN_AND_RUN' && surprisePhase === 'COMMAND_RUNNING') {
      if (cmdStepMode) {
        surprisePhase = 'COMMAND_PAUSED';
        updateHud();
        return;
      }
      cmdStepPendingTimer = window.setTimeout(() => {
        cmdStepPendingTimer = null;
        runNextCommandStep();
      }, 95);
      return;
    }

    if (wasCorridor) {
      const atJunction = isJunctionAt(currentMission, activeFace, explorerCoord, steppedDir);
      if (portalDir !== null || atJunction) {
        corridorQueue = [];
        return;
      }
      if (corridorQueue.length > 0) {
        const nextD = corridorQueue.shift()!;
        startSingleStep(nextD, true);
        return;
      }
    }

    if (queuedDir) {
      const nextQ = queuedDir;
      queuedDir = null;
      handleMoveIntent(nextQ, true);
      return;
    }

    if (heldDirs.length > 0) {
      const holdDir = heldDirs[heldDirs.length - 1];
      if (portalDir !== holdDir) {
        handleMoveIntent(holdDir, false);
      }
    }
  };

  const stepTransition = (dt: number) => {
    const tr = activeTransition;
    if (!tr || tr.token !== runToken) return;
    const tCfg = KUP_CONFIG.timing;
    const N = currentMission.maze.gridSize;

    if (phase === 'APPROACH') {
      tr.elapsed += dt;
      const u = Math.min(1, tr.elapsed / tCfg.approach);
      const pStart = new THREE.Vector3(
        ...cellToLocalPos(tr.fromFace, tr.fromCoord.col, tr.fromCoord.row, tileLift, N)
      );
      const pSeam = new THREE.Vector3(
        ...edgeSeamLocalPos(tr.fromFace, tr.fromDir, tr.portal.fromIndex, tileLift, N)
      );
      const pos = pStart.lerp(pSeam, easeOutCubic(u));
      const nrm = new THREE.Vector3(...FACE_BASES[tr.fromFace].normal);
      const fwd = new THREE.Vector3(...getEdgeLocalVec(tr.fromFace, tr.fromDir));
      const faceUp = new THREE.Vector3(...FACE_BASES[tr.fromFace].up);
      kupScene.setExplorerPose(
        pos,
        nrm,
        fwd,
        u * Math.PI * 2,
        1 - u * 0.35,
        cameraMode === 'FACE' ? 1 - u * 0.5 : 0,
        faceUp,
        tr.fromDir
      );
      if (u >= 1) {
        tr.elapsed = 0;
        if (tr.skipZoomOut) {
          phase = 'ROTATE_CUBE';
        } else {
          phase = 'ZOOM_OUT';
          tr.camFrom = tr.fromPose;
          tr.camTo = tr.overviewPose;
        }
        updateHud();
      }
      return;
    }

    if (phase === 'ZOOM_OUT') {
      tr.elapsed += dt;
      const u = Math.min(1, tr.elapsed / tCfg.zoomOut);
      interpolateCamera(tr.camFrom, tr.camTo, u);
      kupScene.setShadowOpacity(u);
      const pSeam = new THREE.Vector3(
        ...edgeSeamLocalPos(tr.fromFace, tr.fromDir, tr.portal.fromIndex, tileLift, N)
      );
      const nrm = new THREE.Vector3(...FACE_BASES[tr.fromFace].normal);
      const fwd = new THREE.Vector3(...getEdgeLocalVec(tr.fromFace, tr.fromDir));
      const faceUp = new THREE.Vector3(...FACE_BASES[tr.fromFace].up);
      kupScene.setExplorerPose(pSeam, nrm, fwd, 0, 0, (1 - u) * 0.5, faceUp, tr.fromDir);
      if (u >= 1) {
        tr.elapsed = 0;
        phase = 'SHOW_EDGE';
        updateHud();
      }
      return;
    }

    if (phase === 'SHOW_EDGE') {
      tr.elapsed += dt;
      kupScene.setShadowOpacity(1);
      if (tr.elapsed >= tCfg.showEdge) {
        tr.elapsed = 0;
        phase = 'ROTATE_CUBE';
        updateHud();
      }
      return;
    }

    if (phase === 'ROTATE_CUBE') {
      tr.elapsed += dt;
      const u = Math.min(1, tr.elapsed / tCfg.rotateCube);
      const e = easeInOutCubic(u);
      kupScene.cubeGroup.quaternion.slerpQuaternions(tr.startQuat, tr.endQuat, e);
      kupScene.setShadowOpacity(1);

      const nFrom = new THREE.Vector3(...FACE_BASES[tr.fromFace].normal);
      const nTo = new THREE.Vector3(...FACE_BASES[tr.portal.toFace].normal);
      const curNormal = nFrom.clone().lerp(nTo, e).normalize();

      const fFrom = new THREE.Vector3(...getEdgeLocalVec(tr.fromFace, tr.fromDir));
      const fTo = new THREE.Vector3(...getEdgeLocalVec(tr.portal.toFace, tr.portal.toEdge)).negate();
      const curFwd = fFrom.clone().lerp(fTo, e).normalize();

      const pFromSeam = new THREE.Vector3(
        ...edgeSeamLocalPos(tr.fromFace, tr.fromDir, tr.portal.fromIndex, tileLift, N)
      );
      const pToSeam = new THREE.Vector3(
        ...edgeSeamLocalPos(tr.portal.toFace, tr.portal.toEdge, tr.portal.toIndex, tileLift, N)
      );
      const seamCenter = pFromSeam.clone().lerp(pToSeam, e);
      seamCenter.addScaledVector(curNormal, Math.sin(Math.PI * e) * 0.032);
      const toFaceUp = new THREE.Vector3(...FACE_BASES[tr.portal.toFace].up);
      kupScene.setExplorerPose(seamCenter, curNormal, curFwd, u * Math.PI * 2, 0.85, 0, toFaceUp);

      if (u >= 1) {
        kupScene.cubeGroup.quaternion.copy(tr.endQuat);
        orientation = tr.endOri;
        tr.elapsed = 0;
        tr.camFrom = {
          pos: kupScene.camera.position.clone(),
          quat: kupScene.camera.quaternion.clone(),
          zoom: kupScene.camera.zoom
        };
        tr.camTo = tr.toPose;
        phase = 'ZOOM_IN';
        updateHud();
      }
      return;
    }

    if (phase === 'ZOOM_IN') {
      tr.elapsed += dt;
      const u = Math.min(1, tr.elapsed / tCfg.zoomIn);
      interpolateCamera(tr.camFrom, tr.camTo, u);
      kupScene.setShadowOpacity(1 - u);
      const pSeam = new THREE.Vector3(
        ...edgeSeamLocalPos(tr.portal.toFace, tr.portal.toEdge, tr.portal.toIndex, tileLift, N)
      );
      const nrm = new THREE.Vector3(...FACE_BASES[tr.portal.toFace].normal);
      const fwd = new THREE.Vector3(...getEdgeLocalVec(tr.portal.toFace, tr.portal.toEdge)).negate();
      const toFaceUp = new THREE.Vector3(...FACE_BASES[tr.portal.toFace].up);
      const inwardDir = oppositeDir(tr.portal.toEdge);
      kupScene.setExplorerPose(pSeam, nrm, fwd, 0, 0, easeInOutCubic(u), toFaceUp, inwardDir);
      if (u >= 1) {
        applyCameraPose(tr.toPose);
        cameraMode = 'FACE';
        kupScene.setShadowOpacity(0);
        tr.elapsed = 0;
        phase = 'STEP_IN';
        updateHud();
      }
      return;
    }

    if (phase === 'STEP_IN') {
      tr.elapsed += dt;
      const u = Math.min(1, tr.elapsed / tCfg.stepIn);
      const pSeam = new THREE.Vector3(
        ...edgeSeamLocalPos(tr.portal.toFace, tr.portal.toEdge, tr.portal.toIndex, tileLift, N)
      );
      const pDest = new THREE.Vector3(
        ...cellToLocalPos(tr.portal.toFace, tr.destCoord.col, tr.destCoord.row, tileLift, N)
      );
      const pos = pSeam.lerp(pDest, easeOutCubic(u));
      const nrm = new THREE.Vector3(...FACE_BASES[tr.portal.toFace].normal);
      const inwardDir = oppositeDir(tr.portal.toEdge);
      const fwd = new THREE.Vector3(...getEdgeLocalVec(tr.portal.toFace, inwardDir));
      const toFaceUp = new THREE.Vector3(...FACE_BASES[tr.portal.toFace].up);
      kupScene.setExplorerPose(pos, nrm, fwd, u * Math.PI * 2, 1 - u, 1, toFaceUp, inwardDir);

      if (u >= 1) {
        if (tr.token !== runToken) return;
        activeFace = tr.portal.toFace;
        explorerCoord = { ...tr.destCoord };
        facingDir = inwardDir;
        faceRotationCount += 1;
        if (!unlimitedTurns && turnsLeft > 0) {
          turnsLeft -= 1;
        }
        activeTransition = null;
        phase = 'IDLE';
        gameState = 'PLAYING';
        clearInputs();
        setTempAnimState('LANDING', 180);
        kupAudio.play('CUBE_LAND');
        recordVisitedCell(activeFace, explorerCoord);
        syncExplorerToCell(0, 0);
        if (!activeSurprise && !unlimitedTurns && turnsLeft === 1) {
          setTransientBubble(feedback.pick('LAST_TURN'), 2800);
        }

        const hitSeal = checkSealArrival();
        if (activeSurprise?.mode === 'HARD_SURPRISE_PLAN_AND_RUN' && surprisePhase === 'COMMAND_RUNNING') {
          if (!hitSeal) {
            if (cmdStepMode) {
              surprisePhase = 'COMMAND_PAUSED';
            } else {
              cmdStepPendingTimer = window.setTimeout(() => {
                cmdStepPendingTimer = null;
                runNextCommandStep();
              }, 140);
            }
          }
          updateHud();
          updateDebugPanel();
          return;
        }
        if (!hitSeal) {
          const nextQuiz = maybeTriggerScheduledQuiz(null);
          if (nextQuiz) {
            openQuiz(nextQuiz);
          } else {
            checkFeasibility();
          }
        }
        updateHud();
        updateDebugPanel();
      }
    }
  };

  // --- Event handlers ---
  const handleKeyDown = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'BUTTON' || target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')
    ) {
      if (e.key === ' ' || e.key === 'Enter') return;
    }

    if (import.meta.env.DEV && (e.key === 'F3' || (e.shiftKey && (e.key === 'D' || e.key === 'd')))) {
      e.preventDefault();
      debugVisible = !debugVisible;
      debugPanel.hidden = !debugVisible;
      updateDebugPanel();
      return;
    }

    if (e.key === 'r' || e.key === 'R') {
      e.preventDefault();
      context.audio.play('start');
      resetState();
      return;
    }

    if (e.key === ' ') {
      e.preventDefault();
      if (!e.repeat) toggleCameraMode();
      return;
    }

    if (e.key === 'Enter' && !hasStarted && gameState === 'PLAYING') {
      e.preventDefault();
      enterGameFromOverview();
      return;
    }

    const dir = mapKeyToDir(e.key);
    if (!dir) return;
    e.preventDefault();
    if (e.repeat) return;

    if (!heldDirs.includes(dir)) heldDirs.push(dir);
    handleMoveIntent(dir, true);
  };

  const handleKeyUp = (e: KeyboardEvent) => {
    const dir = mapKeyToDir(e.key);
    if (!dir) return;
    heldDirs = heldDirs.filter((d) => d !== dir);
    if (portalStopLockDir === dir) portalStopLockDir = null;
  };

  // Pointer drag/swipe for camera-only orbit inspection mode
  const handlePointerDown = (e: PointerEvent) => {
    if (gameState !== 'INSPECTING' || phase !== 'IDLE') return;
    isDraggingOrbit = true;
    didOrbitDrag = false;
    dragStartPt = { x: e.clientX, y: e.clientY };
    dragStartAz = inspectAzOffset;
    dragStartEl = inspectElOffset;
    canvas.setPointerCapture?.(e.pointerId);
  };

  const handlePointerMove = (e: PointerEvent) => {
    if (!isDraggingOrbit || !dragStartPt || gameState !== 'INSPECTING') return;
    const dx = e.clientX - dragStartPt.x;
    const dy = e.clientY - dragStartPt.y;
    if (Math.hypot(dx, dy) > 5) didOrbitDrag = true;
    inspectAzOffset = dragStartAz - dx * 0.45;
    inspectElOffset = Math.max(-58, Math.min(48, dragStartEl + dy * 0.35));
    applyCameraPose(buildOverviewPose(inspectAzOffset, inspectElOffset));
  };

  const handlePointerUp = (e: PointerEvent) => {
    if (!isDraggingOrbit) return;
    isDraggingOrbit = false;
    dragStartPt = null;
    canvas.releasePointerCapture?.(e.pointerId);
  };

  const handleCanvasClick = (e: MouseEvent) => {
    if (didOrbitDrag) {
      didOrbitDrag = false;
      return;
    }
    if (
      gameState === 'QUESTION_ACTIVE' ||
      gameState === 'QUESTION_FEEDBACK' ||
      gameState === 'COLLECTING_SEAL' ||
      gameState === 'LEVEL_COMPLETED' ||
      gameState === 'LEVEL_FAILED' ||
      gameState === 'INSPECTING'
    ) {
      return;
    }

    const now = performance.now();
    const clickPos = { x: e.clientX, y: e.clientY };

    if (!hasStarted) {
      if (
        kupScene.pickExplorer(e.clientX, e.clientY) ||
        kupScene.pickFace(e.clientX, e.clientY) === activeFace
      ) {
        enterGameFromOverview();
      }
      return;
    }

    if (isPlayerControlAllowed() && cameraMode === 'FACE') {
      const arrowDir = kupScene.pickPortalArrow(e.clientX, e.clientY);
      if (arrowDir) {
        triggerEdgeTransitionFromPortal(arrowDir);
        lastTapTime = 0;
        lastTapPos = null;
        return;
      }
    }

    const isCloseTap =
      lastTapPos !== null && Math.hypot(clickPos.x - lastTapPos.x, clickPos.y - lastTapPos.y) < 28;
    const isDoubleTap = now - lastTapTime < 290 && isCloseTap;

    if (isDoubleTap) {
      lastTapTime = 0;
      lastTapPos = null;
      corridorQueue = [];
      queuedDir = null;
      toggleCameraMode();
      return;
    }

    lastTapTime = now;
    lastTapPos = clickPos;

    if (cameraMode === 'OVERVIEW') {
      if (
        kupScene.pickExplorer(e.clientX, e.clientY) ||
        kupScene.pickFace(e.clientX, e.clientY) === activeFace
      ) {
        startCameraTo('FACE', 'PLAYING');
      }
      return;
    }

    const hitTile = kupScene.pickTile(e.clientX, e.clientY);
    if (hitTile && hitTile.face === activeFace) {
      handleTileTap(hitTile.col, hitTile.row);
    }
  };

  const handleRootClick = (e: Event) => {
    const target = e.target as HTMLElement | null;
    if (!target) return;

    // Surprise intro start button
    if (target.closest('[data-surprise-start]') && activeSurprise) {
      context.audio.play('start');
      if (activeSurprise.mode === 'EASY_SURPRISE_MISSING_SEAL') {
        startMissingSealTour(false);
      } else if (activeSurprise.mode === 'MEDIUM_SURPRISE_INVISIBLE_PATH') {
        startInvisiblePathPreview();
      } else {
        surprisePhase = 'COMMAND_EDITING';
        cameraMode = 'OVERVIEW';
        applyCameraPose(buildOverviewPose());
        updateHud();
        updateDebugPanel();
      }
      return;
    }

    // Surprise open button after completing 4th normal level
    if (target.closest('[data-open-surprise-btn]')) {
      context.audio.play('start');
      loadSurpriseMode(difficulty, createRandomSeed(), false);
      return;
    }

    // Surprise Play Again (NEW verified seed!)
    if (target.closest('[data-s-play-again]')) {
      context.audio.play('start');
      loadSurpriseMode(difficulty, createRandomSeed(), false);
      return;
    }

    // Missing Seal 3-option SVG selection
    const mOpt = target.closest<HTMLButtonElement>('[data-missing-opt]');
    if (mOpt && activeSurprise?.mode === 'EASY_SURPRISE_MISSING_SEAL' && surprisePhase === 'MISSING_SEAL_SELECTION') {
      const sid = mOpt.dataset.missingOpt as SealId;
      if (sid === activeSurprise.missingSeal) {
        context.audio.play('success');
        revealedPedestalFaces = new Set();
        kupScene.setPedestalCoverMode('all_hidden');
        surprisePhase = 'SEAL_SEARCH';
        hasStarted = true;
        cameraMode = 'FACE';
        applyCameraPose(buildFacePose(orientation, activeFace));
        syncExplorerToCell(0, 0);
        setTransientBubble('Doğru! Şimdi onun yerini bul.', 3200);
        updateHud();
        updateDebugPanel();
      } else {
        missingWrongPicked.add(sid);
        missingWrongCount += 1;
        missingShakingId = sid;
        context.audio.play('error');
        updateHud();
        window.setTimeout(() => {
          if (missingShakingId === sid) {
            missingShakingId = null;
            updateHud();
          }
        }, 380);
      }
      return;
    }

    // Planla ve Çalıştır command panel actions
    if (activeSurprise?.mode === 'HARD_SURPRISE_PLAN_AND_RUN') {
      const pushUndo = () => {
        cmdUndoStack.push(cmdBlocks.map((b) => ({ ...b })));
        if (cmdUndoStack.length > 30) cmdUndoStack.shift();
      };

      const addBtn = target.closest<HTMLButtonElement>('[data-cmd-add]');
      if (addBtn && surprisePhase !== 'COMMAND_RUNNING') {
        const type = addBtn.dataset.cmdAdd as CommandType;
        const res = addAndMergeCommand(cmdBlocks, type, MAX_COMMAND_BLOCKS, MAX_COMMAND_REPEAT);
        if (res.changed) {
          pushUndo();
          cmdBlocks = res.list;
          cmdSelectedIdx = cmdBlocks.length - 1;
          cmdErrorBlockIdx = null;
          cmdErrorMsg = null;
          kupAudio.play('COMMAND_ADD');
        } else if (res.reason === 'MAX_BLOCKS') {
          kupAudio.play('PLAYER_BLOCKED');
          setTransientBubble(`En fazla ${MAX_COMMAND_BLOCKS} komut ekleyebilirsin.`);
        }
        updateHud();
        return;
      }

      const incBtn = target.closest<HTMLButtonElement>('[data-cmd-inc]');
      if (incBtn && surprisePhase !== 'COMMAND_RUNNING') {
        const idx = Number(incBtn.dataset.cmdInc);
        if (cmdBlocks[idx] && cmdBlocks[idx].type !== 'CHANGE_FACE' && cmdBlocks[idx].repeat < MAX_COMMAND_REPEAT) {
          pushUndo();
          cmdBlocks[idx] = { ...cmdBlocks[idx], repeat: cmdBlocks[idx].repeat + 1 };
          updateHud();
        }
        return;
      }

      const decBtn = target.closest<HTMLButtonElement>('[data-cmd-dec]');
      if (decBtn && surprisePhase !== 'COMMAND_RUNNING') {
        const idx = Number(decBtn.dataset.cmdDec);
        if (cmdBlocks[idx] && cmdBlocks[idx].repeat > 1) {
          pushUndo();
          cmdBlocks[idx] = { ...cmdBlocks[idx], repeat: cmdBlocks[idx].repeat - 1 };
          updateHud();
        }
        return;
      }

      const upBtn = target.closest<HTMLButtonElement>('[data-cmd-up]');
      if (upBtn && surprisePhase !== 'COMMAND_RUNNING') {
        const idx = Number(upBtn.dataset.cmdUp);
        if (idx > 0 && idx < cmdBlocks.length) {
          pushUndo();
          const tmp = cmdBlocks[idx - 1];
          cmdBlocks[idx - 1] = cmdBlocks[idx];
          cmdBlocks[idx] = tmp;
          cmdSelectedIdx = idx - 1;
          updateHud();
        }
        return;
      }

      const downBtn = target.closest<HTMLButtonElement>('[data-cmd-down]');
      if (downBtn && surprisePhase !== 'COMMAND_RUNNING') {
        const idx = Number(downBtn.dataset.cmdDown);
        if (idx >= 0 && idx < cmdBlocks.length - 1) {
          pushUndo();
          const tmp = cmdBlocks[idx + 1];
          cmdBlocks[idx + 1] = cmdBlocks[idx];
          cmdBlocks[idx] = tmp;
          cmdSelectedIdx = idx + 1;
          updateHud();
        }
        return;
      }

      const delBtn = target.closest<HTMLButtonElement>('[data-cmd-del]');
      if (delBtn && surprisePhase !== 'COMMAND_RUNNING') {
        const idx = Number(delBtn.dataset.cmdDel);
        if (idx >= 0 && idx < cmdBlocks.length) {
          pushUndo();
          cmdBlocks.splice(idx, 1);
          cmdSelectedIdx = null;
          cmdErrorBlockIdx = null;
          cmdErrorMsg = null;
          kupAudio.play('COMMAND_REMOVE');
          updateHud();
        }
        return;
      }

      const selRow = target.closest<HTMLElement>('[data-cmd-select]');
      if (selRow && surprisePhase !== 'COMMAND_RUNNING') {
        cmdSelectedIdx = Number(selRow.dataset.cmdSelect);
        updateHud();
        return;
      }

      if (target.closest('[data-cmd-undo]') && surprisePhase !== 'COMMAND_RUNNING') {
        const prev = cmdUndoStack.pop();
        if (prev) {
          cmdBlocks = prev;
          cmdErrorBlockIdx = null;
          cmdErrorMsg = null;
          updateHud();
        }
        return;
      }

      if (target.closest('[data-cmd-clear]') && surprisePhase !== 'COMMAND_RUNNING') {
        if (cmdBlocks.length > 0) {
          pushUndo();
          cmdBlocks = [];
          cmdSelectedIdx = null;
          cmdErrorBlockIdx = null;
          cmdErrorMsg = null;
          updateHud();
        }
        return;
      }

      if (target.closest('[data-cmd-run]')) {
        startCommandRun(false);
        return;
      }
      if (target.closest('[data-cmd-step]')) {
        startCommandRun(true);
        return;
      }
      if (target.closest('[data-cmd-stop]') || target.closest('[data-cmd-edit-retry]')) {
        stopCommandRun();
        return;
      }
    }

    if (target.closest('[data-hint-btn]') || target.closest('[data-mascot-hint-btn]')) {
      requestHint();
      return;
    }
    if (target.closest('[data-inspect-btn]')) {
      toggleInspection();
      return;
    }
    if (target.closest('[data-replay-btn]')) {
      context.audio.play('start');
      resetState(true);
      return;
    }
    if (target.closest('[data-next-level-btn]')) {
      context.audio.play('start');
      loadMission(difficulty, Math.min(3, currentLevelIdx + 1), createRandomSeed());
      return;
    }
    if (target.closest('[data-open-help-btn]')) {
      const helpDock = document.querySelector<HTMLButtonElement>('[data-action="help"]');
      helpDock?.click();
      return;
    }
    if (target.closest('[data-go-diff-btn]')) {
      const introBtn = document.querySelector<HTMLButtonElement>('[data-action="intro"]');
      introBtn?.click();
      return;
    }
    if (target.closest('[data-go-menu-btn]')) {
      context.exitToMenu();
      return;
    }

    const lvlBtn = target.closest<HTMLButtonElement>('[data-level-btn]');
    if (lvlBtn && !lvlBtn.disabled) {
      const idx = Number(lvlBtn.dataset.levelBtn);
      if (idx === 4) {
        if (!isSurpriseUnlocked(difficulty)) {
          context.audio.play('click');
          setTransientBubble('Önce dört bölümü tamamlamalısın.', 2800);
          return;
        }
        context.audio.play('start');
        loadSurpriseMode(difficulty, createRandomSeed(), false);
        return;
      }
      if (Number.isInteger(idx) && idx >= 0 && idx < 4 && idx <= unlockedByDiff[difficulty]) {
        context.audio.play('click');
        loadMission(difficulty, idx, createRandomSeed());
      }
      return;
    }

    const optBtn = target.closest<HTMLButtonElement>('[data-quiz-option]');
    if (optBtn && activeQuestion && gameState === 'QUESTION_ACTIVE') {
      const optId = optBtn.dataset.quizOption;
      const chosen = activeQuestion.options.find((o) => o.id === optId);
      if (!chosen) return;
      if (chosen.isCorrect) {
        correctAnswersCount += 1;
        quizFeedback = { correct: true, message: `${feedback.pick('QUIZ_CORRECT')} ${activeQuestion.explanation}` };
        kupAudio.play('ANSWER_CORRECT');
      } else {
        quizFeedback = { correct: false, message: `${feedback.pick('QUIZ_WRONG')} ${activeQuestion.explanation}` };
        kupAudio.play('ANSWER_INCORRECT');
        // Non-destructive camera peek to overview showing the real cube orientation cleanly
        if (activeQuestion.previewOrientation) {
          applyCameraPose(buildOverviewPose());
          kupScene.setShadowOpacity(1);
        }
      }
      gameState = 'QUESTION_FEEDBACK';
      updateHud();
      updateDebugPanel();
      return;
    }

    if (target.closest('[data-quiz-continue]') && gameState === 'QUESTION_FEEDBACK') {
      activeQuestion = null;
      quizFeedback = null;
      if (quizReturnPose) {
        applyCameraPose(quizReturnPose);
        quizReturnPose = null;
      }
      kupScene.setShadowOpacity(cameraMode === 'OVERVIEW' ? 1 : 0);
      gameState = 'PLAYING';
      checkFeasibility();
      updateHud();
      updateDebugPanel();
    }
  };

  const handleDebugClick = (e: Event) => {
    const target = e.target as HTMLElement | null;
    if (!target) return;

    const diffBtn = target.closest<HTMLButtonElement>('[data-debug-diff]');
    if (diffBtn) {
      const nd = diffBtn.dataset.debugDiff as DifficultyLevel;
      unlockedByDiff[nd] = 3;
      loadMission(nd, 0, createRandomSeed());
      return;
    }
    if (target.closest('[data-debug-unlock-s]')) {
      for (let i = 0; i < 4; i++) completedByDiff[difficulty].add(i);
      unlockedByDiff[difficulty] = 3;
      surpriseJustUnlocked = true;
      if (surpriseUnlockTimer !== null) window.clearTimeout(surpriseUnlockTimer);
      surpriseUnlockTimer = window.setTimeout(() => {
        surpriseJustUnlocked = false;
        surpriseUnlockTimer = null;
        renderLevelTrack();
      }, 1500);
      gameState = 'LEVEL_COMPLETED';
      updateHud();
      updateDebugPanel();
      return;
    }
    const sBtn = target.closest<HTMLButtonElement>('[data-debug-surprise]');
    if (sBtn) {
      const sd = sBtn.dataset.debugSurprise as DifficultyLevel;
      loadSurpriseMode(sd, createRandomSeed(), false);
      return;
    }
    if (target.closest('[data-debug-replay-preview]') && activeSurprise) {
      if (activeSurprise.mode === 'EASY_SURPRISE_MISSING_SEAL') {
        startMissingSealTour(false);
      } else if (activeSurprise.mode === 'MEDIUM_SURPRISE_INVISIBLE_PATH') {
        startInvisiblePathPreview();
      }
      return;
    }
    const lvlBtn = target.closest<HTMLButtonElement>('[data-debug-lvl]');
    if (lvlBtn) {
      const idx = Number(lvlBtn.dataset.debugLvl);
      unlockedByDiff[difficulty] = 3;
      loadMission(difficulty, idx, createRandomSeed());
      return;
    }
    if (target.closest('[data-debug-quiz]')) {
      const qType =
        currentMission.level.questionSchedule[0] ??
        (difficulty === 'zor' ? 'DOUBLE_TURN' : 'SINGLE_TURN');
      const q = generateQuizQuestion(qType, orientation, createRandomSeed(), 'dbg');
      openQuiz(q);
      return;
    }
    if (target.closest('[data-debug-new]')) {
      if (activeSurprise) loadSurpriseMode(difficulty, createRandomSeed(), false);
      else loadMission(difficulty, currentLevelIdx, createRandomSeed());
      return;
    }
    if (target.closest('[data-debug-apply-seed]')) {
      const input = debugPanel.querySelector<HTMLInputElement>('[data-debug-seed-input]');
      const parsed = Number(input?.value);
      if (Number.isFinite(parsed)) {
        if (activeSurprise) loadSurpriseMode(difficulty, Math.floor(Math.abs(parsed)), false);
        else loadMission(difficulty, currentLevelIdx, Math.floor(Math.abs(parsed)));
      }
      return;
    }
    if (target.closest('[data-debug-validate]')) {
      currentMission.maze.validationResult = validateMaze({
        seed: currentMission.maze.seed,
        gridSize: currentMission.maze.gridSize,
        faces: currentMission.maze.faces,
        startPosition: currentMission.maze.startPosition,
        targetPosition: currentMission.maze.targetPosition,
        sealPositions: currentMission.maze.sealPositions,
        edgeConnections: currentMission.maze.edgeConnections,
        allowedRotations: currentMission.allowedRotations
      });
      updateDebugPanel();
      return;
    }
    if (target.closest('[data-debug-solution]')) {
      showSolutionSummary = !showSolutionSummary;
      updateDebugPanel();
    }
  };

  const handleDebugChange = (e: Event) => {
    const target = e.target as HTMLInputElement | null;
    if (target?.matches('[data-debug-unlimited]')) {
      unlimitedTurns = target.checked;
      if (gameState === 'LEVEL_FAILED' && unlimitedTurns) {
        gameState = 'PLAYING';
      }
      updateHud();
      updateDebugPanel();
    }
  };

  const handleResize = () => {
    const rect = canvasWrap.getBoundingClientRect();
    kupScene.resize(Math.max(1, Math.floor(rect.width)), Math.max(1, Math.floor(rect.height)));
  };

  const handleBlur = () => {
    heldDirs = [];
    portalStopLockDir = null;
    isDraggingOrbit = false;
  };

  const handleVisibility = () => {
    if (document.hidden) {
      heldDirs = [];
      portalStopLockDir = null;
      isDraggingOrbit = false;
      cmdPausePreview = true;
    } else {
      cmdPausePreview = false;
      lastFrameTime = performance.now();
    }
  };

  const resizeObserver = new ResizeObserver(() => handleResize());
  resizeObserver.observe(canvasWrap);

  window.addEventListener('keydown', handleKeyDown);
  window.addEventListener('keyup', handleKeyUp);
  window.addEventListener('blur', handleBlur);
  window.addEventListener('resize', handleResize);
  document.addEventListener('visibilitychange', handleVisibility);
  canvas.addEventListener('click', handleCanvasClick);
  canvas.addEventListener('pointerdown', handlePointerDown);
  window.addEventListener('pointermove', handlePointerMove);
  window.addEventListener('pointerup', handlePointerUp);
  root.addEventListener('click', handleRootClick);
  debugPanel.addEventListener('change', handleDebugChange);
  debugPanel.addEventListener('click', handleDebugClick);

  handleResize();
  loadMission(difficulty, 0, createRandomSeed());

  const animate = (now: number) => {
    if (disposed) return;
    const rawDt = (now - lastFrameTime) / 1000;
    lastFrameTime = now;
    const dt = Math.min(Math.max(rawDt, 0), 0.05);
    const timeSec = (now - startTimeMs) / 1000;

    fpsAccum += rawDt;
    fpsFrames += 1;
    if (fpsAccum >= 0.45) {
      currentFps = Math.round(fpsFrames / fpsAccum);
      fpsAccum = 0;
      fpsFrames = 0;
      // Adaptive quality hysteresis (stable windows so quality never flickers!)
      if (currentFps < 26) {
        lowFpsStreak += 1;
        highFpsStreak = 0;
        if (lowFpsStreak >= 4 && currentQuality !== 'LOW') {
          currentQuality = currentQuality === 'HIGH' ? 'MEDIUM' : 'LOW';
          kupScene.setQualityLevel(currentQuality);
          lowFpsStreak = 0;
        }
      } else if (currentFps >= 52) {
        highFpsStreak += 1;
        lowFpsStreak = 0;
        if (highFpsStreak >= 6 && currentQuality !== 'HIGH') {
          currentQuality = currentQuality === 'LOW' ? 'MEDIUM' : 'HIGH';
          kupScene.setQualityLevel(currentQuality);
          highFpsStreak = 0;
        }
      } else {
        lowFpsStreak = 0;
        highFpsStreak = 0;
      }
      updateDebugPanel();
    }

    const animPaused = cmdPausePreview || helpModalPaused;

    // Gentle non-intrusive idle nudge after 22s inactivity (never spends hint credit!)
    if (
      !animPaused &&
      !activeSurprise &&
      hasStarted &&
      gameState === 'PLAYING' &&
      !idleNudgeShown &&
      now - lastActionAtMs > 22000
    ) {
      idleNudgeShown = true;
      setTransientBubble(feedback.pick('IDLE_NUDGE'), 4200);
    }

    // --- Faz 5: Missing Seal multi-angle 6-face tour (shows ALL 6 faces including TOP & BOTTOM!) ---
    if (activeSurprise?.mode === 'EASY_SURPRISE_MISSING_SEAL' && !animPaused) {
      if (surprisePhase === 'MEMORY_PREVIEW' || surprisePhase === 'MISSING_SEAL_HIDING') {
        missingTourElapsed += dt;
        const dur =
          surprisePhase === 'MISSING_SEAL_HIDING'
            ? prefersReducedMotion
              ? 1.8
              : 4.0
            : missingTourDuration;
        const p = Math.min(1, missingTourElapsed / dur);
        previewFill.style.width = `${Math.round((1 - p) * 100)}%`;

        // Sweep azimuth full 360° AND rock elevation +38° -> -42° so TOP, BOTTOM & ALL 4 sides show clearly!
        const az = p * 360;
        const elOffset =
          p < 0.5
            ? Math.sin(p * Math.PI * 2) * 8
            : -70 * Math.sin(((p - 0.5) / 0.5) * Math.PI);
        applyCameraPose(buildOverviewPose(az, elOffset));
        kupScene.setShadowOpacity(1);

        if (p >= 1) {
          if (surprisePhase === 'MEMORY_PREVIEW') {
            if (missingTourIsRecall) {
              previewBar.hidden = true;
              if (missingWrongPicked.size === 0 && revealedPedestalFaces.size === 0 && !hasStarted) {
                kupScene.setPedestalCoverMode('missing', activeSurprise.missingFace);
                surprisePhase = 'MISSING_SEAL_SELECTION';
                applyCameraPose(buildOverviewPose());
              } else if (hasStarted) {
                kupScene.setPedestalCoverMode('selective', null, revealedPedestalFaces);
                surprisePhase = 'SEAL_SEARCH';
                cameraMode = 'FACE';
                applyCameraPose(buildFacePose(orientation, activeFace));
              } else {
                kupScene.setPedestalCoverMode('missing', activeSurprise.missingFace);
                surprisePhase = 'MISSING_SEAL_SELECTION';
                applyCameraPose(buildOverviewPose());
              }
            } else {
              // Hide 1 seal neutrally & run short comparison tour!
              kupScene.setPedestalCoverMode('missing', activeSurprise.missingFace);
              surprisePhase = 'MISSING_SEAL_HIDING';
              missingTourElapsed = 0;
              previewLabel.textContent = 'Karşılaştır';
            }
          } else {
            previewBar.hidden = true;
            surprisePhase = 'MISSING_SEAL_SELECTION';
            applyCameraPose(buildOverviewPose());
          }
          updateHud();
          updateDebugPanel();
        }
      }
    }

    // --- Faz 5: Invisible Path sequential golden preview & Fog-of-War ---
    if (activeSurprise?.mode === 'MEDIUM_SURPRISE_INVISIBLE_PATH' && !animPaused) {
      if (surprisePhase === 'PATH_PREVIEW' && pathPreviewSteps.length > 0) {
        const stepSec = prefersReducedMotion ? 0.14 : activeSurprise.previewStepMs / 1000;
        pathPreviewTimer += dt;
        while (pathPreviewTimer >= stepSec && pathPreviewIdx < pathPreviewSteps.length) {
          pathPreviewTimer -= stepSec;
          pathPreviewIdx += 1;
          kupAudio.play('PATH_PREVIEW');
        }
        const frac = Math.min(1, pathPreviewIdx / pathPreviewSteps.length);
        previewFill.style.width = `${Math.round((1 - frac) * 100)}%`;

        const head = pathPreviewSteps[Math.min(pathPreviewIdx - 1, pathPreviewSteps.length - 1)];
        // Smoothly orbit overview toward head face without mutating real cube/explorer state!
        const azByFace: Record<FaceId, number> = {
          TOP: 0,
          FRONT: -10,
          RIGHT: 25,
          BACK: 165,
          LEFT: -115,
          BOTTOM: 0
        };
        const elByFace: Record<FaceId, number> = {
          TOP: 12,
          FRONT: -15,
          RIGHT: -15,
          BACK: -15,
          LEFT: -15,
          BOTTOM: -72
        };
        const targetPose = buildOverviewPose(azByFace[head.faceId], elByFace[head.faceId]);
        kupScene.camera.position.lerp(targetPose.pos, Math.min(1, dt * 4.5));
        kupScene.camera.quaternion.slerp(targetPose.quat, Math.min(1, dt * 4.5));
        kupScene.camera.zoom += (targetPose.zoom - kupScene.camera.zoom) * Math.min(1, dt * 4.5);
        kupScene.camera.updateProjectionMatrix();

        kupScene.setPathGlow(pathPreviewSteps.slice(0, pathPreviewIdx), timeSec);

        if (pathPreviewIdx >= pathPreviewSteps.length && pathPreviewTimer >= 0.85) {
          previewBar.hidden = true;
          kupScene.setPathGlow([], timeSec);
          hasStarted = true;
          cameraMode = 'FACE';
          applyCameraPose(buildFacePose(orientation, activeFace));
          syncExplorerToCell(0, 0);
          surprisePhase = 'HIDDEN_PATH_PLAYING';
          updateHud();
          updateDebugPanel();
        }
      } else if (surprisePhase === 'HIDDEN_PATH_PLAYING') {
        kupScene.setFogOfWar(
          true,
          activeFace,
          explorerCoord,
          visitedCellKeys,
          activeSurprise.visibilityRadius,
          false
        );
        kupScene.setPathGlow(pathRecallGlowCells, timeSec);
      } else if (surprisePhase === 'SURPRISE_COMPLETED') {
        kupScene.setPathGlow(playerTakenCells, timeSec);
      }
    }

    // Sync 3D seal pedestal states with live single source of truth
    const sealStatuses = computeSealStatuses();
    const hideId =
      currentMission.level.hideTargetIdentity &&
      gameState !== 'LEVEL_COMPLETED' &&
      collectedSeals.length < currentMission.level.targetSeals.length;
    const hiddenSeal =
      hideId && currentMission.level.targetSeals.length > 0
        ? currentMission.level.targetSeals[0]
        : null;
    kupScene.setSealVisualStates(sealStatuses, timeSec, hideId, hiddenSeal);
    kupScene.stepGoalBurst(dt);

    // Adjacent tile highlights & portal arrow only when player is actively PLAYING in FACE view
    if (phase === 'IDLE' && gameState === 'PLAYING' && hasStarted && cameraMode === 'FACE') {
      kupScene.updateAdjacentHighlights(
        activeFace,
        getAdjacentWalkable(activeFace, explorerCoord),
        timeSec
      );
      const pDir = getPortalDirAt(currentMission, activeFace, explorerCoord);
      kupScene.updatePortalArrow(
        activeFace,
        pDir ? explorerCoord : null,
        pDir,
        timeSec,
        turnsLeft <= 0 && !unlimitedTurns
      );
    } else {
      kupScene.updateAdjacentHighlights(null, [], timeSec);
      kupScene.updatePortalArrow(null, null, null, timeSec);
    }

    const N = currentMission.maze.gridSize;
    if (phase === 'WALKING_STEP' && activeStep) {
      activeStep.elapsed += dt;
      const u = Math.min(1, activeStep.elapsed / activeStep.duration);
      const pA = new THREE.Vector3(
        ...cellToLocalPos(
          activeFace,
          activeStep.from.col,
          activeStep.from.row,
          getSurfaceLift(activeFace, activeStep.from),
          N
        )
      );
      const pB = new THREE.Vector3(
        ...cellToLocalPos(
          activeFace,
          activeStep.to.col,
          activeStep.to.row,
          getSurfaceLift(activeFace, activeStep.to),
          N
        )
      );
      const pos = pA.lerp(pB, u);
      const nrm = new THREE.Vector3(...FACE_BASES[activeFace].normal);
      const fwd = new THREE.Vector3(...getEdgeLocalVec(activeFace, activeStep.dir));
      const faceUp = new THREE.Vector3(...FACE_BASES[activeFace].up);
      kupScene.setExplorerPose(pos, nrm, fwd, u * Math.PI * 2, 1, 1, faceUp, activeStep.dir);
      if (u >= 1) finishActiveStep();
    } else if (phase === 'CAMERA_TOGGLE' && camToggleStart && camToggleEnd) {
      camToggleElapsed += dt;
      const u = Math.min(1, camToggleElapsed / KUP_CONFIG.timing.cameraToggle);
      interpolateCamera(camToggleStart, camToggleEnd, u);
      const targetFaceAmt = cameraMode === 'FACE' ? u : 1 - u;
      kupScene.setShadowOpacity(1 - targetFaceAmt);
      const pos = new THREE.Vector3(
        ...cellToLocalPos(
          activeFace,
          explorerCoord.col,
          explorerCoord.row,
          getSurfaceLift(activeFace, explorerCoord),
          N
        )
      );
      const nrm = new THREE.Vector3(...FACE_BASES[activeFace].normal);
      const fwd = new THREE.Vector3(...getEdgeLocalVec(activeFace, facingDir));
      const faceUp = new THREE.Vector3(...FACE_BASES[activeFace].up);
      kupScene.setExplorerPose(
        pos,
        nrm,
        fwd,
        0,
        0,
        easeInOutCubic(targetFaceAmt),
        faceUp,
        facingDir
      );
      if (u >= 1) {
        applyCameraPose(camToggleEnd);
        camToggleStart = null;
        camToggleEnd = null;
        phase = 'IDLE';
        syncExplorerToCell(0, 0);
        updateHud();
        updateDebugPanel();
      }
    } else if (phase !== 'IDLE') {
      stepTransition(dt);
    } else {
      syncExplorerToCell(0, 0);
    }

    kupScene.render();
    rafId = requestAnimationFrame(animate);
  };

  rafId = requestAnimationFrame(animate);

  const cleanup = () => {
    disposed = true;
    runToken += 1;
    clearTimers();
    clearSurpriseTimers();
    if (animOverrideTimer !== null) {
      window.clearTimeout(animOverrideTimer);
      animOverrideTimer = null;
    }
    unsubHelpToggle?.();
    kupAudio.dispose();
    clearInputs();
    resetSurpriseVisuals();
    cancelAnimationFrame(rafId);
    resizeObserver.disconnect();
    window.removeEventListener('keydown', handleKeyDown);
    window.removeEventListener('keyup', handleKeyUp);
    window.removeEventListener('blur', handleBlur);
    window.removeEventListener('resize', handleResize);
    document.removeEventListener('visibilitychange', handleVisibility);
    canvas.removeEventListener('click', handleCanvasClick);
    canvas.removeEventListener('pointerdown', handlePointerDown);
    window.removeEventListener('pointermove', handlePointerMove);
    window.removeEventListener('pointerup', handlePointerUp);
    root.removeEventListener('click', handleRootClick);
    debugPanel.removeEventListener('change', handleDebugChange);
    debugPanel.removeEventListener('click', handleDebugClick);
    kupScene.dispose();
    root.remove();
    activeCleanup = null;
  };

  activeCleanup = cleanup;
}

export { DIFFICULTY_CONFIG, FACE_SEAL_MAP, LEVEL_DEFINITIONS };

const oyun5: GameModule = {
  mount: (container, context) => mountKup(container, context),
  unmount: () => {
    if (activeCleanup) {
      activeCleanup();
    }
  }
};

export default oyun5;
