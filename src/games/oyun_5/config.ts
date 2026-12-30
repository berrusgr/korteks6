import type { Dir, FaceId, SealId } from './types';

export const KUP_CONFIG = {
  gridSize: 9,
  cubeHalfSize: 1.0,
  startFace: 'TOP' as FaceId,
  startCoord: { col: 4, row: 4 },
  startFacing: 'RIGHT' as Dir,
  targetSeal: 'leaf' as SealId,
  maxTurns: 3,

  /** Palette derived directly from references/kup/cube-overview.png & cube-face.png */
  palette: {
    pathCream: 0xfff0d0,
    pathTop: 0xfff8e8,
    pathSide: 0xe5bf88,
    tealFace: 0x316f66,
    tealRecess: 0x24554f,
    amberFrame: 0xe5a34b,
    amberShade: 0xc4822e,
    outlineBrown: 0x432711,
    sproutGreen: 0x67b848,
    sproutDark: 0x3b7d2b,
    explorerHat: 0xffcf33,
    explorerLamp: 0xfffbe0,
    explorerPack: 0xf26b2a,
    explorerTunic: 0xe0b47c,
    explorerSkin: 0xffdcb8,
    explorerBoot: 0x6b4123,
    sparkleGold: 0xffd633,
    shadowColor: 0xc8c7da
  },

  /** Orthographic camera framing (full-height column canvas with generous roll & zoom margin) */
  camera: {
    frustumHalf: 2.26,
    overviewDistance: 6.8,
    overviewAzimuthDeg: 45,
    overviewElevationDeg: 35.264,
    overviewZoom: 1.0,
    faceDistance: 6.8,
    faceZoom: 1.56,
    near: 0.1,
    far: 20,
    /** Gentle offset so cube sits cleanly between top HUD and bottom blue cube track */
    overviewCenterYOffset: -0.02,
    faceCenterYOffset: 0.0
  },

  /** Transition timings in seconds (total normal FACE->FACE = 3.20s) */
  timing: {
    /** Duration of a single player tile step in seconds (200 ms) */
    stepDuration: 0.20,
    /** One-shot goal sparkle burst duration in seconds */
    goalBurstDuration: 1.15,
    approach: 0.30,
    zoomOut: 0.60,
    showEdge: 0.40,
    rotateCube: 1.00,
    zoomIn: 0.60,
    stepIn: 0.30,
    cameraToggle: 0.52,
    /** Debug-only auto-walk speed along interior maze cells (cells/sec) */
    preWalkCellsPerSec: 5.5
  },

  /** Tile & frame physical dimensions in cube-local units (cube edge = 2.0) */
  geometry: {
    frameWidth: 0.072,
    frameHeight: 0.082,
    pathHeight: 0.088,
    pathTileGap: 0.01,
    outlineThickness: 0.02,
    pedestalRadius: 0.215,
    pedestalHeight: 0.062,
    shadowY: -1.84
  }
} as const;
