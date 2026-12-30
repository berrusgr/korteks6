import * as THREE from 'three';
import { KUP_CONFIG } from './config';
import {
  ALL_DIRS,
  ALL_FACE_IDS,
  FACE_BASES,
  cellToLocalPos,
  edgeIndexToCoord,
  edgeSeamLocalPos
} from './cube_math';
import { createExplorerModel } from './explorer_model';
import {
  createClosedGateTexture,
  createCornerCapTexture,
  createIvySprigTexture,
  createMoveHighlightTexture,
  createPedestalShadowTexture,
  createStoneTileSideTexture,
  createStoneTileTopTexture,
  createTealPlateTexture,
  createWoodFrameTexture
} from './maze_textures';
import { CUBE_FACES } from './levels';
import type { Dir, EdgeConnection, FaceDef, FaceId, SealId, SealStatus } from './types';

function createToonGradient(bands: number[]): THREE.DataTexture {
  const data = new Uint8Array(bands.length * 4);
  for (let i = 0; i < bands.length; i++) {
    const v = Math.round(bands[i] * 255);
    data[i * 4 + 0] = v;
    data[i * 4 + 1] = v;
    data[i * 4 + 2] = v;
    data[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, bands.length, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/** Push transformed positions/normals/uvs/edges of a non-indexed BoxGeometry into flat arrays */
function appendBoxToMerged(
  positions: number[],
  normals: number[],
  uvs: number[],
  edgeLines: number[],
  w: number,
  h: number,
  d: number,
  matrix: THREE.Matrix4
): void {
  const box = new THREE.BoxGeometry(w, h, d);
  const nonIdx = box.toNonIndexed();
  nonIdx.applyMatrix4(matrix);
  const pAttr = nonIdx.getAttribute('position');
  const nAttr = nonIdx.getAttribute('normal');
  const uvAttr = nonIdx.getAttribute('uv');
  const tileLen = Math.max(w, h, 0.25);
  for (let i = 0; i < pAttr.count; i++) {
    positions.push(pAttr.getX(i), pAttr.getY(i), pAttr.getZ(i));
    normals.push(nAttr.getX(i), nAttr.getY(i), nAttr.getZ(i));
    uvs.push(uvAttr.getX(i) * (tileLen * 1.4), uvAttr.getY(i));
  }
  const eGeo = new THREE.EdgesGeometry(box, 35);
  eGeo.applyMatrix4(matrix);
  const ep = eGeo.getAttribute('position');
  for (let i = 0; i < ep.count; i++) {
    edgeLines.push(ep.getX(i), ep.getY(i), ep.getZ(i));
  }
  box.dispose();
  nonIdx.dispose();
  eGeo.dispose();
}

/** Crisp cartoon vector CanvasTexture for each of the 6 seals on round cream pedestals */
function createSealTexture(seal: SealId): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  ctx.save();
  ctx.translate(size / 2, size / 2);

  // Round cream disc surface
  ctx.beginPath();
  ctx.arc(0, 0, 114, 0, Math.PI * 2);
  ctx.fillStyle = '#FFF8E8';
  ctx.fill();
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#432711';
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, 96, 0, Math.PI * 2);
  ctx.strokeStyle = '#E5BF88';
  ctx.lineWidth = 5;
  ctx.stroke();

  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#432711';
  ctx.lineWidth = 11;

  switch (seal) {
    case 'star': {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const angle = -Math.PI / 2 + (i * Math.PI) / 5;
        const r = i % 2 === 0 ? 72 : 34;
        const x = Math.cos(angle) * r;
        const y = Math.sin(angle) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fillStyle = '#FFD13B';
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -48);
      ctx.lineTo(10, -20);
      ctx.lineTo(-16, -20);
      ctx.closePath();
      ctx.fillStyle = '#FFF2A6';
      ctx.fill();
      break;
    }
    case 'moon': {
      ctx.beginPath();
      ctx.arc(-8, 0, 64, 0.25 * Math.PI, 1.75 * Math.PI, false);
      ctx.quadraticCurveTo(-18, 0, 37, 45);
      ctx.closePath();
      ctx.fillStyle = '#B89CF5';
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'drop': {
      ctx.beginPath();
      ctx.moveTo(0, -68);
      ctx.bezierCurveTo(38, -18, 54, 16, 54, 30);
      ctx.arc(0, 26, 52, 0.08 * Math.PI, 0.92 * Math.PI, false);
      ctx.bezierCurveTo(-54, 16, -38, -18, 0, -68);
      ctx.closePath();
      ctx.fillStyle = '#53B7F6';
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(-18, 22, 9, 20, -0.3, 0, Math.PI * 2);
      ctx.fillStyle = '#BCE8FF';
      ctx.fill();
      break;
    }
    case 'flame': {
      ctx.beginPath();
      ctx.moveTo(2, -70);
      ctx.bezierCurveTo(42, -32, 58, 12, 44, 46);
      ctx.bezierCurveTo(32, 68, -28, 70, -42, 44);
      ctx.bezierCurveTo(-58, 14, -36, -18, -14, -34);
      ctx.bezierCurveTo(-14, -14, -6, -8, -4, -12);
      ctx.bezierCurveTo(-12, -34, -8, -56, 2, -70);
      ctx.closePath();
      ctx.fillStyle = '#FF7E2B';
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(2, -16);
      ctx.bezierCurveTo(22, 6, 24, 38, 0, 44);
      ctx.bezierCurveTo(-22, 38, -20, 10, 2, -16);
      ctx.fillStyle = '#FFD14D';
      ctx.fill();
      break;
    }
    case 'leaf': {
      ctx.beginPath();
      ctx.moveTo(54, -54);
      ctx.bezierCurveTo(-18, -62, -64, -16, -54, 54);
      ctx.bezierCurveTo(18, 62, 64, 16, 54, -54);
      ctx.closePath();
      const grad = ctx.createLinearGradient(-46, 46, 46, -46);
      grad.addColorStop(0, '#3DB856');
      grad.addColorStop(1, '#7CE65E');
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-48, 48);
      ctx.quadraticCurveTo(0, 6, 42, -40);
      ctx.lineWidth = 9;
      ctx.strokeStyle = '#2B5B20';
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-12, 14);
      ctx.lineTo(-26, -8);
      ctx.moveTo(8, -4);
      ctx.lineTo(28, -2);
      ctx.lineWidth = 6;
      ctx.stroke();
      break;
    }
    case 'crystal': {
      ctx.beginPath();
      ctx.moveTo(0, -68);
      ctx.lineTo(54, -8);
      ctx.lineTo(0, 68);
      ctx.lineTo(-54, -8);
      ctx.closePath();
      ctx.fillStyle = '#97D2FF';
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-54, -8);
      ctx.lineTo(54, -8);
      ctx.moveTo(0, -68);
      ctx.lineTo(-18, -8);
      ctx.lineTo(0, 68);
      ctx.lineTo(18, -8);
      ctx.closePath();
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#3B6EA8';
      ctx.stroke();
      break;
    }
  }

  ctx.restore();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/** Neutral cover disc textures for Kayıp Mühür ('blank' neutral or '?' mystery) */
function createCoverDiscTexture(withQuestion: boolean): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);
  ctx.save();
  ctx.translate(size / 2, size / 2);

  ctx.beginPath();
  ctx.arc(0, 0, 114, 0, Math.PI * 2);
  ctx.fillStyle = withQuestion ? '#EEF2F6' : '#F3EFE6';
  ctx.fill();
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#432711';
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, 94, 0, Math.PI * 2);
  ctx.strokeStyle = withQuestion ? '#CBD5E1' : '#DFD7C8';
  ctx.lineWidth = 5;
  ctx.stroke();

  if (withQuestion) {
    ctx.fillStyle = '#475569';
    ctx.font = '800 124px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', 0, 8);
  }
  ctx.restore();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/** Small crisp status badge texture overlaid on 3D seal pedestals (never color-only!) */
function createStatusBadgeTexture(kind: 'check' | 'lock'): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  ctx.save();
  ctx.translate(size / 2, size / 2);

  // Outer pill circle
  ctx.beginPath();
  ctx.arc(0, 0, 52, 0, Math.PI * 2);
  ctx.fillStyle = kind === 'check' ? '#22C55E' : '#64748B';
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#FFFFFF';
  ctx.stroke();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#432711';
  ctx.stroke();

  if (kind === 'check') {
    ctx.beginPath();
    ctx.moveTo(-22, 2);
    ctx.lineTo(-6, 18);
    ctx.lineTo(24, -16);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 12;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
  } else {
    // Padlock shackle
    ctx.beginPath();
    ctx.arc(0, -10, 15, Math.PI, 0, false);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.stroke();
    // Padlock body
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.roundRect(-20, -6, 40, 30, 6);
    ctx.fill();
    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.arc(0, 9, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Build a soft lavender-grey elliptical drop shadow texture */
function createShadowTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(w / 2, h / 2, 18, w / 2, h / 2, w / 2);
  grad.addColorStop(0, 'rgba(130, 132, 168, 0.34)');
  grad.addColorStop(0.65, 'rgba(150, 152, 188, 0.16)');
  grad.addColorStop(1, 'rgba(150, 152, 188, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Crisp 4-point golden sparkle shape */
function createSparkleMesh(mat: THREE.Material, outlineMat: THREE.Material, scale: number): THREE.Group {
  const g = new THREE.Group();
  const shape = new THREE.Shape();
  const outer = 0.088 * scale;
  const inner = 0.029 * scale;
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const r = i % 2 === 0 ? outer : inner;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  const geo = new THREE.ShapeGeometry(shape);
  const fill = new THREE.Mesh(geo, mat);
  fill.position.z = 0.002;
  g.add(fill);

  const edge = new THREE.LineLoop(
    new THREE.BufferGeometry().setFromPoints(shape.getPoints(8)),
    outlineMat
  );
  edge.position.z = 0.004;
  g.add(edge);
  return g;
}

/** Cute tiny flat two-leaf green sprout tucked cleanly INSIDE each face corner */
function createCornerSproutTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.translate(size / 2, size / 2);

  const drawLeaf = (rot: number, fill: string) => {
    ctx.save();
    ctx.rotate(rot);
    ctx.beginPath();
    ctx.moveTo(0, 18);
    ctx.bezierCurveTo(-24, 2, -26, -32, 0, -48);
    ctx.bezierCurveTo(26, -32, 24, 2, 0, 18);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#432711';
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, 10);
    ctx.lineTo(0, -34);
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#2B5B20';
    ctx.stroke();
    ctx.restore();
  };

  drawLeaf(-0.55, '#72C94E');
  drawLeaf(0.55, '#4FA638');

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeFaceBasisMatrix(faceId: FaceId): THREE.Matrix4 {
  const b = FACE_BASES[faceId];
  const m = new THREE.Matrix4();
  m.makeBasis(
    new THREE.Vector3(...b.right),
    new THREE.Vector3(...b.up),
    new THREE.Vector3(...b.normal)
  );
  return m;
}

export interface TileHitData {
  face: FaceId;
  col: number;
  row: number;
}

export type ExplorerAnimState =
  | 'IDLE'
  | 'WALKING'
  | 'TURNING'
  | 'APPROACHING_EDGE'
  | 'CROSSING_EDGE'
  | 'LANDING'
  | 'COLLECTING'
  | 'THINKING'
  | 'CELEBRATING'
  | 'BLOCKED';

export type QualityLevel = 'HIGH' | 'MEDIUM' | 'LOW';

export interface KupSceneHandle {
  scene: THREE.Scene;
  camera: THREE.OrthographicCamera;
  renderer: THREE.WebGLRenderer;
  cubeGroup: THREE.Group;
  shadowMesh: THREE.Mesh;
  sparkleMeshes: THREE.Group[];
  rebuildMaze: (
    faces: Record<FaceId, FaceDef>,
    gridSize: number,
    edgeConnections?: readonly EdgeConnection[]
  ) => void;
  setSealVisualStates: (
    states: Record<SealId, SealStatus>,
    timeSec: number,
    hideTargetIdentity?: boolean,
    hiddenSeal?: SealId | null
  ) => void;
  setPedestalCoverMode: (
    mode: 'normal' | 'missing' | 'all_hidden' | 'selective',
    missingFace?: FaceId | null,
    revealedFaces?: ReadonlySet<FaceId>
  ) => void;
  setFogOfWar: (
    enabled: boolean,
    activeFace: FaceId | null,
    explorerCoord: { col: number; row: number } | null,
    visitedKeys: ReadonlySet<string>,
    radius: number,
    revealAll?: boolean
  ) => void;
  setPathGlow: (
    cells: readonly { faceId: FaceId; col: number; row: number }[],
    timeSec: number
  ) => void;
  setQualityLevel: (level: QualityLevel) => void;
  triggerSealCollectAnim: (faceId: FaceId, coord: { col: number; row: number }) => void;
  setShadowOpacity: (opacity: number) => void;
  setExplorerPose: (
    localPos: THREE.Vector3,
    localNormal: THREE.Vector3,
    localForward: THREE.Vector3,
    walkPhase: number,
    walkAmp: number,
    faceBillboardAmount: number,
    activeFaceUpLocal: THREE.Vector3,
    facingDir?: Dir,
    animState?: ExplorerAnimState,
    timeSec?: number
  ) => void;
  updateAdjacentHighlights: (
    activeFace: FaceId | null,
    coords: readonly { col: number; row: number }[],
    timeSec: number
  ) => void;
  updatePortalArrow: (
    activeFace: FaceId | null,
    coord: { col: number; row: number } | null,
    dir: Dir | null,
    timeSec: number,
    blocked?: boolean
  ) => void;
  triggerGoalBurst: (faceId: FaceId, coord: { col: number; row: number }) => void;
  stepGoalBurst: (dt: number) => void;
  clearGoalBurst: () => void;
  pickTile: (clientX: number, clientY: number) => TileHitData | null;
  pickExplorer: (clientX: number, clientY: number) => boolean;
  pickFace: (clientX: number, clientY: number) => FaceId | null;
  pickPortalArrow: (clientX: number, clientY: number) => Dir | null;
  resize: (width: number, height: number) => void;
  render: () => void;
  getStats: () => { drawCalls: number; triangles: number };
  dispose: () => void;
}

export function createKupScene(canvas: HTMLCanvasElement): KupSceneHandle {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance'
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;

  const scene = new THREE.Scene();

  const { frustumHalf, near, far } = KUP_CONFIG.camera;
  const camera = new THREE.OrthographicCamera(-frustumHalf, frustumHalf, frustumHalf, -frustumHalf, near, far);

  // Bright, warm Illustrator toon lighting so all 3 visible faces stay cream & teal (never muddy)
  const hemi = new THREE.HemisphereLight(0xffffff, 0xf2eee5, 1.32);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xfffcf2, 0.85);
  keyLight.position.set(3.2, 6.4, 4.5);
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0xffffff, 0.42);
  fillLight.position.set(-4.0, 2.0, 3.0);
  scene.add(fillLight);

  const disposables: (THREE.BufferGeometry | THREE.Material | THREE.Texture)[] = [];
  const toonGrad = createToonGradient([0.88, 0.96, 1.0]);
  const toonGradSoft = createToonGradient([0.91, 1.0]);
  disposables.push(toonGrad, toonGradSoft);

  const p = KUP_CONFIG.palette;
  const gCfg = KUP_CONFIG.geometry;
  const H = KUP_CONFIG.cubeHalfSize;
  let activeGridSize: number = KUP_CONFIG.gridSize;
  let activeFaces: Record<FaceId, FaceDef> = CUBE_FACES;
  let cellSize = (H * 2) / activeGridSize;

  const stoneTopTex = createStoneTileTopTexture();
  const stoneSideTex = createStoneTileSideTexture();
  const woodFrameTex = createWoodFrameTexture();
  const cornerCapTex = createCornerCapTexture();
  const closedGateTex = createClosedGateTexture();
  const moveHlTex = createMoveHighlightTexture();
  const pedShadowTex = createPedestalShadowTexture();

  const tealFaceMats = new Map<FaceId, THREE.MeshToonMaterial>();
  for (const fid of ALL_FACE_IDS) {
    const t = createTealPlateTexture(fid);
    const m = new THREE.MeshToonMaterial({ color: 0xffffff, map: t, gradientMap: toonGrad });
    tealFaceMats.set(fid, m);
    disposables.push(t, m);
  }

  const coreMat = new THREE.MeshToonMaterial({ color: 0x141b38, gradientMap: toonGradSoft });
  const pathTopMat = new THREE.MeshToonMaterial({ color: 0xffffff, map: stoneTopTex, gradientMap: toonGradSoft });
  const pathSideMat = new THREE.MeshToonMaterial({ color: 0xffffff, map: stoneSideTex, gradientMap: toonGradSoft });
  const frameMat = new THREE.MeshToonMaterial({ color: 0xffffff, map: woodFrameTex, gradientMap: toonGrad });
  const cornerCapMat = new THREE.MeshToonMaterial({ color: 0xffffff, map: cornerCapTex, gradientMap: toonGrad });
  const portalPostMat = new THREE.MeshToonMaterial({ color: 0xe3a854, map: woodFrameTex, gradientMap: toonGrad });
  const pedestalSideMat = new THREE.MeshToonMaterial({ color: 0xffffff, map: stoneSideTex, gradientMap: toonGradSoft });
  const sparkleMat = new THREE.MeshBasicMaterial({ color: p.sparkleGold, side: THREE.DoubleSide });
  const outlineMat = new THREE.LineBasicMaterial({ color: 0x2c2038 });
  const innerLineMat = new THREE.LineBasicMaterial({
    color: 0x464a70,
    transparent: true,
    opacity: 0.28
  });
  const tileDropShadowMat = new THREE.MeshBasicMaterial({
    color: 0x0a0f28,
    transparent: true,
    opacity: 0.44,
    depthWrite: false
  });
  const pedShadowMat = new THREE.MeshBasicMaterial({
    map: pedShadowTex,
    transparent: true,
    depthWrite: false
  });
  const ivyTex = createIvySprigTexture();
  const ivyMat = new THREE.MeshBasicMaterial({
    map: ivyTex,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  const bushLightMat = new THREE.MeshToonMaterial({ color: 0x7cb8ff, gradientMap: toonGradSoft });
  const bushDarkMat = new THREE.MeshToonMaterial({ color: 0xa689f2, gradientMap: toonGradSoft });
  const bushHullMat = new THREE.MeshBasicMaterial({ color: 0x231d42, side: THREE.BackSide });
  const bushSphereGeo = new THREE.OctahedronGeometry(0.056, 0);
  const sproutTex = createCornerSproutTexture();
  const sproutMat = new THREE.MeshBasicMaterial({
    map: sproutTex,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  disposables.push(
    stoneTopTex,
    stoneSideTex,
    woodFrameTex,
    cornerCapTex,
    closedGateTex,
    moveHlTex,
    pedShadowTex,
    ivyTex,
    coreMat,
    pathTopMat,
    pathSideMat,
    frameMat,
    cornerCapMat,
    portalPostMat,
    pedestalSideMat,
    sparkleMat,
    outlineMat,
    innerLineMat,
    tileDropShadowMat,
    pedShadowMat,
    ivyMat,
    bushLightMat,
    bushDarkMat,
    bushHullMat,
    bushSphereGeo,
    sproutTex,
    sproutMat
  );

  const cubeGroup = new THREE.Group();
  scene.add(cubeGroup);

  // Solid matte dark teal inner cube (flush inside frame)
  const coreGeo = new THREE.BoxGeometry(H * 2 - 0.006, H * 2 - 0.006, H * 2 - 0.006);
  const coreMesh = new THREE.Mesh(coreGeo, coreMat);
  cubeGroup.add(coreMesh);
  disposables.push(coreGeo);

  // Shared outer frame & 2-stepped carved sandstone shrine plinth geometries
  const frameW = gCfg.frameWidth;
  const plateGeo = new THREE.PlaneGeometry(H * 2, H * 2);
  const ph = gCfg.pedestalHeight;
  const pr = gCfg.pedestalRadius;
  // Two-stepped carved circular sandstone pedestal (bottom -> wide lower step -> upper beveled shrine)
  const pedLathePts = [
    new THREE.Vector2(0.002, -ph / 2),
    new THREE.Vector2(pr * 1.18, -ph / 2),
    new THREE.Vector2(pr * 1.16, -ph / 2 + ph * 0.40),
    new THREE.Vector2(pr * 1.04, -ph / 2 + ph * 0.44),
    new THREE.Vector2(pr * 1.02, ph / 2 - 0.004),
    new THREE.Vector2(pr * 0.99, ph / 2),
    new THREE.Vector2(0.002, ph / 2)
  ];
  const pedestalSideGeo = new THREE.LatheGeometry(pedLathePts, 32);
  const pedestalEdgeGeo = new THREE.EdgesGeometry(pedestalSideGeo, 24);
  const discGeo = new THREE.CircleGeometry(pr * 0.98, 28);
  const sproutGeo = new THREE.PlaneGeometry(0.19, 0.19);
  const hitInvisibleMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  disposables.push(plateGeo, pedestalSideGeo, pedestalEdgeGeo, discGeo, sproutGeo, hitInvisibleMat);

  // Cache the 6 crisp vector seal textures once (shared across all regenerated mazes!)
  const sealMaterials = new Map<SealId, THREE.MeshBasicMaterial>();
  for (const sid of ['star', 'moon', 'drop', 'flame', 'leaf', 'crystal'] as const) {
    const tex = createSealTexture(sid);
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true });
    sealMaterials.set(sid, mat);
    disposables.push(tex, mat);
  }

  const checkBadgeTex = createStatusBadgeTexture('check');
  const lockBadgeTex = createStatusBadgeTexture('lock');
  const blankDiscTex = createCoverDiscTexture(false);
  const mysteryDiscTex = createCoverDiscTexture(true);
  const checkBadgeMat = new THREE.MeshBasicMaterial({ map: checkBadgeTex, transparent: true, depthWrite: false });
  const lockBadgeMat = new THREE.MeshBasicMaterial({ map: lockBadgeTex, transparent: true, depthWrite: false });
  const blankDiscMat = new THREE.MeshBasicMaterial({ map: blankDiscTex, transparent: true });
  const mysteryDiscMat = new THREE.MeshBasicMaterial({ map: mysteryDiscTex, transparent: true });
  const badgeGeo = new THREE.PlaneGeometry(0.16, 0.16);
  const pedShadowGeo = new THREE.PlaneGeometry(gCfg.pedestalRadius * 2.55, gCfg.pedestalRadius * 2.55);
  const closedEdgeMat = new THREE.MeshToonMaterial({ color: 0xffffff, map: closedGateTex, gradientMap: toonGrad });
  const fogCoverMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const glowMat = new THREE.MeshBasicMaterial({
    color: 0xffe066,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  disposables.push(
    checkBadgeTex,
    lockBadgeTex,
    blankDiscTex,
    mysteryDiscTex,
    checkBadgeMat,
    lockBadgeMat,
    blankDiscMat,
    mysteryDiscMat,
    badgeGeo,
    pedShadowGeo,
    closedEdgeMat,
    fogCoverMat,
    glowMat
  );

  interface SealVisualRef {
    seal: SealId;
    faceId: FaceId;
    discMesh: THREE.Mesh;
    pedGroup: THREE.Group;
    discMat: THREE.MeshBasicMaterial;
    checkBadge: THREE.Mesh;
    lockBadge: THREE.Mesh;
    sparkles: THREE.Group[];
  }
  let sealVisuals: SealVisualRef[] = [];
  let fogInstanced: THREE.InstancedMesh | null = null;
  let fogCellMeta: { faceId: FaceId; col: number; row: number; baseMatrix: THREE.Matrix4 }[] = [];
  let glowInstanced: THREE.InstancedMesh | null = null;
  const maxGlowInstances = 160;
  let pedestalCoverMode: 'normal' | 'missing' | 'all_hidden' | 'selective' = 'normal';
  let pedestalMissingFace: FaceId | null = null;
  let pedestalRevealedFaces: ReadonlySet<FaceId> = new Set();
  let collectAnimFace: FaceId | null = null;
  let collectAnimElapsed = 0;

  // Dedicated dynamic group for generated maze geometry (safely disposed & rebuilt without leaking shared assets!)
  const mazeGroup = new THREE.Group();
  cubeGroup.add(mazeGroup);
  let mazeDisposables: THREE.BufferGeometry[] = [];
  let facePlates: { mesh: THREE.Mesh; face: FaceId }[] = [];
  let sparkleMeshes: THREE.Group[] = [];

  const faceBasisCache = new Map<FaceId, THREE.Matrix4>();
  const faceQuatCache = new Map<FaceId, THREE.Quaternion>();
  for (const fid of ALL_FACE_IDS) {
    const m = makeFaceBasisMatrix(fid);
    faceBasisCache.set(fid, m);
    faceQuatCache.set(fid, new THREE.Quaternion().setFromRotationMatrix(m));
  }

  // Refined soft glowing stepping-stone highlight plane (replaces flat harsh square ring!)
  const hlPlaneGeo = new THREE.PlaneGeometry(0.96, 0.96);
  const hlPlaneMat = new THREE.MeshBasicMaterial({
    map: moveHlTex,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  disposables.push(hlPlaneGeo, hlPlaneMat);

  const adjacentHighlights: THREE.Group[] = [];
  for (let i = 0; i < 4; i++) {
    const hg = new THREE.Group();
    const plate = new THREE.Mesh(hlPlaneGeo, hlPlaneMat);
    plate.position.z = 0.002;
    hg.add(plate);
    hg.scale.setScalar(cellSize);
    hg.visible = false;
    cubeGroup.add(hg);
    adjacentHighlights.push(hg);
  }

  const disposeMazeGeometry = () => {
    for (const geo of mazeDisposables) {
      geo.dispose();
    }
    mazeDisposables = [];
    while (mazeGroup.children.length > 0) {
      mazeGroup.remove(mazeGroup.children[0]);
    }
    facePlates = [];
    sparkleMeshes.length = 0;
    sealVisuals = [];
    fogInstanced = null;
    fogCellMeta = [];
    glowInstanced = null;
  };

  const rebuildMaze = (
    faces: Record<FaceId, FaceDef>,
    gridSize: number,
    edgeConnections?: readonly EdgeConnection[]
  ) => {
    disposeMazeGeometry();
    activeFaces = faces;
    activeGridSize = gridSize;
    cellSize = (H * 2) / activeGridSize;

    for (const hg of adjacentHighlights) {
      hg.scale.setScalar(cellSize);
    }

    let totalPathTiles = 0;
    for (const fid of ALL_FACE_IDS) {
      for (const row of faces[fid].rows) {
        for (const ch of row) {
          if (ch === '.') totalPathTiles++;
        }
      }
    }

    const tileW = cellSize - gCfg.pathTileGap * 0.42;
    const tileGeo = new THREE.BoxGeometry(tileW, gCfg.pathHeight, tileW);
    const tileMats = [pathSideMat, pathSideMat, pathTopMat, pathSideMat, pathSideMat, pathSideMat];
    const tileInstanced = new THREE.InstancedMesh(tileGeo, tileMats, totalPathTiles);
    mazeDisposables.push(tileGeo);

    // Soft dark-teal recessed ambient drop-shadow rims directly underneath every stone path tile
    const tileShadowGeo = new THREE.PlaneGeometry(tileW + 0.042, tileW + 0.042);
    const tileShadowInstanced = new THREE.InstancedMesh(tileShadowGeo, tileDropShadowMat, totalPathTiles);
    mazeDisposables.push(tileShadowGeo);

    const tileEdgePts = [
      new THREE.Vector3(-tileW / 2, gCfg.pathHeight / 2 + 0.002, -tileW / 2),
      new THREE.Vector3(tileW / 2, gCfg.pathHeight / 2 + 0.002, -tileW / 2),
      new THREE.Vector3(tileW / 2, gCfg.pathHeight / 2 + 0.002, tileW / 2),
      new THREE.Vector3(-tileW / 2, gCfg.pathHeight / 2 + 0.002, tileW / 2)
    ];
    const tileOutlineVerts: number[] = [];
    const framePositions: number[] = [];
    const frameNormals: number[] = [];
    const frameUvs: number[] = [];
    const frameEdgeLines: number[] = [];

    // Shared unified corner post & portal post geometries locked solidly to raised sandstone block height!
    const frameDepth = gCfg.frameHeight;
    const cornerSize = frameW + frameDepth + 0.008;
    const cornerCenter = H + (frameDepth - frameW + 0.008) / 2;
    const capGeo = new THREE.BoxGeometry(cornerSize, cornerSize, cornerSize);
    const capEdgeGeo = new THREE.EdgesGeometry(capGeo, 35);
    const postGeo = new THREE.BoxGeometry(0.032, frameW + 0.010, frameDepth + 0.014);
    const postEdgeGeo = new THREE.EdgesGeometry(postGeo, 35);
    const ivyPlaneGeo = new THREE.PlaneGeometry(Math.min(cellSize * 0.56, 0.17), gCfg.pathHeight * 0.96);
    mazeDisposables.push(capGeo, capEdgeGeo, postGeo, postEdgeGeo, ivyPlaneGeo);

    const dummy = new THREE.Object3D();
    const shadowDummy = new THREE.Object3D();
    const tempMat4 = new THREE.Matrix4();
    const localBoxMat = new THREE.Matrix4();
    const rotToY = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
    let tileIdx = 0;

    for (const faceId of ALL_FACE_IDS) {
      const face = faces[faceId];
      const basisMat4 = faceBasisCache.get(faceId)!;
      const faceGroup = new THREE.Group();
      faceGroup.applyMatrix4(basisMat4);
      mazeGroup.add(faceGroup);

      // Rich per-face botanical teal garden base plate
      const plate = new THREE.Mesh(plateGeo, tealFaceMats.get(faceId)!);
      plate.position.z = H;
      faceGroup.add(plate);
      facePlates.push({ mesh: plate, face: faceId });

      const qTileWorld = faceQuatCache.get(faceId)!.clone().multiply(rotToY);
      const qFaceWorld = faceQuatCache.get(faceId)!;

      for (let r = 0; r < activeGridSize; r++) {
        for (let c = 0; c < activeGridSize; c++) {
          if (face.rows[r][c] !== '.') continue;
          const [lx, ly, lz] = cellToLocalPos(faceId, c, r, gCfg.pathHeight / 2 - 0.002, activeGridSize, H);
          dummy.position.set(lx, ly, lz);
          dummy.quaternion.copy(qTileWorld);
          // Flush inside cube frame — eliminates stray beige sliver overhangs around all 4 edges!
          dummy.scale.set(1.0, 1.0, 1.0);
          dummy.updateMatrix();
          tileInstanced.setMatrixAt(tileIdx, dummy.matrix);

          // Recessed drop shadow plate directly over teal void (subtle depth lift for every path!)
          const [sx, sy, sz] = cellToLocalPos(faceId, c, r, 0.0025, activeGridSize, H);
          shadowDummy.position.set(sx, sy, sz);
          shadowDummy.quaternion.copy(qFaceWorld);
          shadowDummy.scale.set(1, 1, 1);
          shadowDummy.updateMatrix();
          tileShadowInstanced.setMatrixAt(tileIdx, shadowDummy.matrix);
          tileIdx++;

          for (let e = 0; e < 4; e++) {
            const a = tileEdgePts[e].clone().applyMatrix4(dummy.matrix);
            const b = tileEdgePts[(e + 1) % 4].clone().applyMatrix4(dummy.matrix);
            tileOutlineVerts.push(a.x, a.y, a.z, b.x, b.y, b.z);
          }
        }
      }

      const pushFrameSeg = (x: number, y: number, w: number, h: number) => {
        localBoxMat.makeTranslation(x, y, H + frameDepth / 2);
        tempMat4.copy(basisMat4).multiply(localBoxMat);
        appendBoxToMerged(framePositions, frameNormals, frameUvs, frameEdgeLines, w, h, frameDepth, tempMat4);
      };

      const addPortalPost = (x: number, y: number, horizontal: boolean) => {
        const post = new THREE.Mesh(postGeo, portalPostMat);
        post.position.set(x, y, H + (frameDepth + 0.016) / 2);
        if (!horizontal) post.rotation.z = Math.PI / 2;
        post.add(new THREE.LineSegments(postEdgeGeo, outlineMat));
        faceGroup.add(post);
      };

      // Cleanly clamp every wall timber segment strictly INSIDE the 4 corner cap blocks!
      const innerMin = -H + frameW;
      const innerMax = H - frameW;

      const buildEdgeFrame = (dir: Dir) => {
        let runStart: number | null = null;
        const flush = (endIdx: number) => {
          if (runStart === null) return;
          const isHoriz = dir === 'UP' || dir === 'DOWN';
          const rawStart = -H + runStart * cellSize;
          const rawEnd = -H + endIdx * cellSize;
          const clampedStart = Math.max(innerMin, rawStart);
          const clampedEnd = Math.min(innerMax, rawEnd);
          const len = clampedEnd - clampedStart;

          if (len > 0.008) {
            const mid = (clampedStart + clampedEnd) / 2;
            if (isHoriz) {
              const yPos = dir === 'UP' ? H - frameW / 2 : -H + frameW / 2;
              pushFrameSeg(mid, yPos, len, frameW);
              // Raised end-cap posts where wall meets a portal bridge opening (not corner caps!)
              if (runStart > 0) addPortalPost(rawStart + 0.014, yPos, true);
              if (endIdx < activeGridSize) addPortalPost(rawEnd - 0.014, yPos, true);
            } else {
              const xPos = dir === 'LEFT' ? -H + frameW / 2 : H - frameW / 2;
              pushFrameSeg(xPos, -mid, frameW, len);
              if (runStart > 0) addPortalPost(xPos, -(rawStart + 0.014), false);
              if (endIdx < activeGridSize) addPortalPost(xPos, -(rawEnd - 0.014), false);
            }
          }
          runStart = null;
        };

        for (let i = 0; i < activeGridSize; i++) {
          const coord = edgeIndexToCoord(dir, i, activeGridSize);
          const isWall = face.rows[coord.row][coord.col] !== '.';
          if (isWall) {
            if (runStart === null) runStart = i;
          } else {
            flush(i);
          }
        }
        flush(activeGridSize);
      };

      for (const dir of ALL_DIRS) {
        buildEdgeFrame(dir);
      }

      const sc = face.sealCoord;
      const pedX = -H + (sc.col + 0.5) * cellSize;
      const pedY = H - (sc.row + 0.5) * cellSize;
      const pedBaseZ = H + gCfg.pathHeight - 0.004;

      // Grounded soft ambient shadow right underneath each round seal pedestal
      const pedShadow = new THREE.Mesh(pedShadowGeo, pedShadowMat);
      pedShadow.position.set(pedX, pedY, pedBaseZ + 0.002);
      faceGroup.add(pedShadow);

      const pedGroup = new THREE.Group();
      pedGroup.position.set(pedX, pedY, pedBaseZ + gCfg.pedestalHeight / 2);
      const pedSide = new THREE.Mesh(pedestalSideGeo, pedestalSideMat);
      pedSide.rotation.x = Math.PI / 2;
      pedGroup.add(pedSide);
      const pedEdges = new THREE.LineSegments(pedestalEdgeGeo, outlineMat);
      pedEdges.rotation.x = Math.PI / 2;
      pedGroup.add(pedEdges);

      const discMat = sealMaterials.get(face.seal)!;
      const disc = new THREE.Mesh(discGeo, discMat);
      disc.position.z = gCfg.pedestalHeight / 2 + 0.003;
      pedGroup.add(disc);

      const checkBadge = new THREE.Mesh(badgeGeo, checkBadgeMat);
      checkBadge.position.set(gCfg.pedestalRadius * 0.68, gCfg.pedestalRadius * 0.62, gCfg.pedestalHeight / 2 + 0.02);
      checkBadge.visible = false;
      pedGroup.add(checkBadge);

      const lockBadge = new THREE.Mesh(badgeGeo, lockBadgeMat);
      lockBadge.position.set(gCfg.pedestalRadius * 0.68, gCfg.pedestalRadius * 0.62, gCfg.pedestalHeight / 2 + 0.02);
      lockBadge.visible = false;
      pedGroup.add(lockBadge);

      faceGroup.add(pedGroup);

      const s1 = createSparkleMesh(sparkleMat, outlineMat, 1.0);
      s1.position.set(pedX + 0.22, pedY + 0.22, pedBaseZ + gCfg.pedestalHeight + 0.04);
      const s2 = createSparkleMesh(sparkleMat, outlineMat, 0.72);
      s2.position.set(pedX + 0.31, pedY + 0.08, pedBaseZ + gCfg.pedestalHeight + 0.03);
      s1.visible = Boolean(face.sparkles);
      s2.visible = Boolean(face.sparkles);
      faceGroup.add(s1, s2);
      sparkleMeshes.push(s1, s2);

      sealVisuals.push({
        seal: face.seal,
        faceId,
        discMesh: disc,
        pedGroup,
        discMat,
        checkBadge,
        lockBadge,
        sparkles: [s1, s2]
      });

      // Cute faceted celestial starlight crystal clusters tucked cleanly into empty (VOID) cosmic corners!
      const crystalScale = activeGridSize <= 5 ? 1.0 : activeGridSize <= 7 ? 0.82 : 0.65;
      const crystalInset = H - frameW - 0.115 * crystalScale;
      const cornerCheck = [
        { row: 0, col: 0, cx: -crystalInset, cy: crystalInset, rz: 0.35 },
        { row: 0, col: activeGridSize - 1, cx: crystalInset, cy: crystalInset, rz: 1.75 },
        { row: activeGridSize - 1, col: 0, cx: -crystalInset, cy: -crystalInset, rz: -1.15 },
        { row: activeGridSize - 1, col: activeGridSize - 1, cx: crystalInset, cy: -crystalInset, rz: 2.45 }
      ];
      for (const cs of cornerCheck) {
        if (face.rows[cs.row][cs.col] === '.') continue;
        const cluster = new THREE.Group();
        cluster.position.set(cs.cx, cs.cy, H + 0.022 * crystalScale);
        cluster.rotation.z = cs.rz;
        cluster.scale.setScalar(crystalScale);
        const shards: [number, number, number, number, number, number, boolean][] = [
          [0, 0, 0.032, 0.62, 0.62, 1.35, false],
          [-0.042, -0.016, 0.018, 0.48, 0.48, 0.96, true],
          [0.038, 0.014, 0.016, 0.44, 0.44, 0.88, false]
        ];
        for (const [px, py, pz, sx, sy, sz, alt] of shards) {
          const m = new THREE.Mesh(bushSphereGeo, alt ? bushDarkMat : bushLightMat);
          m.position.set(px, py, pz);
          m.scale.set(sx, sy, sz);
          m.rotation.set(alt ? 0.22 : -0.14, alt ? -0.18 : 0.15, 0.3);
          const hull = new THREE.Mesh(bushSphereGeo, bushHullMat);
          hull.position.copy(m.position);
          hull.rotation.copy(m.rotation);
          hull.scale.set(sx * 1.14, sy * 1.14, sz * 1.10);
          cluster.add(m, hull);
        }
        faceGroup.add(cluster);
      }
    }

    const mergedFrameGeo = new THREE.BufferGeometry();
    mergedFrameGeo.setAttribute('position', new THREE.Float32BufferAttribute(framePositions, 3));
    mergedFrameGeo.setAttribute('normal', new THREE.Float32BufferAttribute(frameNormals, 3));
    mergedFrameGeo.setAttribute('uv', new THREE.Float32BufferAttribute(frameUvs, 2));
    mazeGroup.add(new THREE.Mesh(mergedFrameGeo, frameMat));
    mazeDisposables.push(mergedFrameGeo);

    const mergedFrameLinesGeo = new THREE.BufferGeometry();
    mergedFrameLinesGeo.setAttribute('position', new THREE.Float32BufferAttribute(frameEdgeLines, 3));
    mazeGroup.add(new THREE.LineSegments(mergedFrameLinesGeo, outlineMat));
    mazeDisposables.push(mergedFrameLinesGeo);

    // 8 unified monolithic brass-riveted corner posts seamlessly joining all 3 meeting timber beams!
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const cap = new THREE.Mesh(capGeo, cornerCapMat);
          cap.position.set(sx * cornerCenter, sy * cornerCenter, sz * cornerCenter);
          cap.add(new THREE.LineSegments(capEdgeGeo, outlineMat));
          mazeGroup.add(cap);
        }
      }
    }

    tileShadowInstanced.instanceMatrix.needsUpdate = true;
    mazeGroup.add(tileShadowInstanced);

    tileInstanced.instanceMatrix.needsUpdate = true;
    mazeGroup.add(tileInstanced);

    const tileOutlineGeo = new THREE.BufferGeometry();
    tileOutlineGeo.setAttribute('position', new THREE.Float32BufferAttribute(tileOutlineVerts, 3));
    mazeGroup.add(new THREE.LineSegments(tileOutlineGeo, innerLineMat));
    mazeDisposables.push(tileOutlineGeo);

    // Draw subtle sealed-barrier notches along explicitly CLOSED edges (so closed gates read clearly!)
    if (edgeConnections) {
      const barGeo = new THREE.BoxGeometry(cellSize * 0.92, 0.062, gCfg.pathHeight + 0.012);
      mazeDisposables.push(barGeo);
      for (const conn of edgeConnections) {
        if (conn.active) continue;
        const addSealBar = (fid: FaceId, dir: Dir, idx: number) => {
          const basisMat4 = faceBasisCache.get(fid)!;
          const bar = new THREE.Mesh(barGeo, closedEdgeMat);
          const pos = edgeSeamLocalPos(fid, dir, idx, gCfg.pathHeight / 2 + 0.006, activeGridSize, H);
          bar.position.set(pos[0], pos[1], pos[2]);
          bar.quaternion.setFromRotationMatrix(basisMat4);
          if (dir === 'LEFT' || dir === 'RIGHT') {
            bar.rotateZ(Math.PI / 2);
          }
          const bEdges = new THREE.LineSegments(new THREE.EdgesGeometry(barGeo, 35), outlineMat);
          bar.add(bEdges);
          mazeDisposables.push(bEdges.geometry);
          mazeGroup.add(bar);
        };
        addSealBar(conn.faceA, conn.dirA, conn.indexA);
        addSealBar(conn.faceB, conn.dirB, conn.indexB);
      }
    }

    // Build reusable Fog-of-War InstancedMesh (Görünmeyen Yol; hidden by default!)
    const totalCells = 6 * activeGridSize * activeGridSize;
    const fogGeo = new THREE.BoxGeometry(cellSize * 0.995, gCfg.pathHeight + 0.016, cellSize * 0.995);
    fogInstanced = new THREE.InstancedMesh(fogGeo, fogCoverMat, totalCells);
    fogInstanced.visible = false;
    fogInstanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mazeDisposables.push(fogGeo);
    const hiddenColor = new THREE.Color(0x192347);
    const fogDummy = new THREE.Object3D();
    let fogIdx = 0;
    for (const fid of ALL_FACE_IDS) {
      const qFog = faceQuatCache.get(fid)!.clone().multiply(rotToY);
      for (let r = 0; r < activeGridSize; r++) {
        for (let c = 0; c < activeGridSize; c++) {
          const [lx, ly, lz] = cellToLocalPos(fid, c, r, (gCfg.pathHeight + 0.016) / 2, activeGridSize, H);
          fogDummy.position.set(lx, ly, lz);
          fogDummy.quaternion.copy(qFog);
          fogDummy.scale.set(1, 1, 1);
          fogDummy.updateMatrix();
          fogInstanced.setMatrixAt(fogIdx, fogDummy.matrix);
          fogInstanced.setColorAt(fogIdx, hiddenColor);
          fogCellMeta.push({ faceId: fid, col: c, row: r, baseMatrix: fogDummy.matrix.clone() });
          fogIdx++;
        }
      }
    }
    fogInstanced.instanceMatrix.needsUpdate = true;
    if (fogInstanced.instanceColor) fogInstanced.instanceColor.needsUpdate = true;
    mazeGroup.add(fogInstanced);

    // Build reusable Golden Path Glow InstancedMesh (Görünmeyen Yol preview & recall!)
    const glowGeo = new THREE.PlaneGeometry(cellSize * 0.88, cellSize * 0.88);
    glowInstanced = new THREE.InstancedMesh(glowGeo, glowMat, maxGlowInstances);
    glowInstanced.count = 0;
    glowInstanced.visible = false;
    glowInstanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mazeDisposables.push(glowGeo);
    mazeGroup.add(glowInstanced);
  };

  // Subtle corner edge trims on the 8 outer cube vertices (shared permanently)
  const outerBoxGeo = new THREE.BoxGeometry(H * 2 + 0.002, H * 2 + 0.002, H * 2 + 0.002);
  const outerEdgesGeo = new THREE.EdgesGeometry(outerBoxGeo, 35);
  const outerEdgesLines = new THREE.LineSegments(outerEdgesGeo, outlineMat);
  cubeGroup.add(outerEdgesLines);
  outerBoxGeo.dispose();
  disposables.push(outerEdgesGeo);

  // Initial static build (replaced right away by controller's generated MazeData)
  rebuildMaze(CUBE_FACES, KUP_CONFIG.gridSize);

  // Stylized 3D Explorer + generous invisible touch hit-sphere
  const explorer = createExplorerModel(toonGrad);
  const expHitGeo = new THREE.SphereGeometry(0.28, 12, 10);
  const expHitMesh = new THREE.Mesh(expHitGeo, hitInvisibleMat);
  expHitMesh.position.set(0, 0.22, 0);
  explorer.root.add(expHitMesh);
  disposables.push(expHitGeo);
  cubeGroup.add(explorer.root);
  disposables.push(...explorer.disposables);

  // Crisp outer edge portal arrow (visible ONLY when explorer stands on a portal cell!)
  const arrowShape = new THREE.Shape();
  arrowShape.moveTo(-0.055, -0.045);
  arrowShape.lineTo(0.055, -0.045);
  arrowShape.lineTo(0.055, 0.02);
  arrowShape.lineTo(0.115, 0.02);
  arrowShape.lineTo(0, 0.145);
  arrowShape.lineTo(-0.115, 0.02);
  arrowShape.lineTo(-0.055, 0.02);
  arrowShape.closePath();

  const arrowGeo = new THREE.ExtrudeGeometry(arrowShape, { depth: 0.032, bevelEnabled: false });
  const arrowEdgeGeo = new THREE.EdgesGeometry(arrowGeo, 30);
  const arrowMat = new THREE.MeshBasicMaterial({ color: 0x5ee08a, side: THREE.DoubleSide });
  const arrowBlockedMat = new THREE.MeshBasicMaterial({ color: 0xf46353, side: THREE.DoubleSide });
  const arrowHitGeo = new THREE.PlaneGeometry(0.38, 0.38);
  const arrowHitMesh = new THREE.Mesh(arrowHitGeo, hitInvisibleMat);
  arrowHitMesh.position.set(0, 0.05, 0.02);

  const portalArrowGroup = new THREE.Group();
  const portalArrowMesh = new THREE.Mesh(arrowGeo, arrowMat);
  const portalArrowLines = new THREE.LineSegments(arrowEdgeGeo, outlineMat);
  portalArrowMesh.add(portalArrowLines);
  portalArrowGroup.add(portalArrowMesh, arrowHitMesh);
  portalArrowGroup.visible = false;
  cubeGroup.add(portalArrowGroup);
  disposables.push(arrowGeo, arrowEdgeGeo, arrowMat, arrowBlockedMat, arrowHitGeo);

  let activeArrowDir: Dir | null = null;

  // One-shot golden sparkle burst pool for reaching the target Leaf seal!
  const burstGroup = new THREE.Group();
  burstGroup.visible = false;
  cubeGroup.add(burstGroup);
  interface BurstParticle {
    mesh: THREE.Group;
    angle: number;
    speed: number;
    spin: number;
    baseScale: number;
  }
  const burstParticles: BurstParticle[] = [];
  const burstCount = 10;
  for (let i = 0; i < burstCount; i++) {
    const sp = createSparkleMesh(sparkleMat, outlineMat, 1.0);
    burstGroup.add(sp);
    burstParticles.push({
      mesh: sp,
      angle: (i / burstCount) * Math.PI * 2 + (i % 2) * 0.12,
      speed: 0.36 + (i % 3) * 0.12,
      spin: (i % 2 === 0 ? 1 : -1) * 2.8,
      baseScale: 0.72 + (i % 3) * 0.24
    });
  }
  let burstElapsed = 0;
  let burstActive = false;

  const updateAdjacentHighlights = (
    activeFace: FaceId | null,
    coords: readonly { col: number; row: number }[],
    timeSec: number
  ) => {
    const pulse = 0.72 + Math.sin(timeSec * 4.0) * 0.20;
    hlPlaneMat.opacity = pulse;

    for (let i = 0; i < adjacentHighlights.length; i++) {
      const hg = adjacentHighlights[i];
      if (!activeFace || i >= coords.length) {
        hg.visible = false;
        continue;
      }
      const c = coords[i];
      const pos = cellToLocalPos(activeFace, c.col, c.row, gCfg.pathHeight + 0.005, activeGridSize, H);
      hg.position.set(pos[0], pos[1], pos[2]);
      hg.quaternion.copy(faceQuatCache.get(activeFace)!);
      hg.visible = true;
    }
  };

  const updatePortalArrow = (
    activeFace: FaceId | null,
    coord: { col: number; row: number } | null,
    dir: Dir | null,
    timeSec: number,
    blocked = false
  ) => {
    if (!activeFace || !coord || !dir) {
      portalArrowGroup.visible = false;
      activeArrowDir = null;
      return;
    }
    activeArrowDir = dir;
    portalArrowMesh.material = blocked ? arrowBlockedMat : arrowMat;

    const b = FACE_BASES[activeFace];
    const edgeIdx = dir === 'UP' || dir === 'DOWN' ? coord.col : coord.row;
    const seamPos = edgeSeamLocalPos(activeFace, dir, edgeIdx, gCfg.pathHeight + 0.045, activeGridSize, H);
    const outVec = new THREE.Vector3(
      dir === 'RIGHT' ? b.right[0] : dir === 'LEFT' ? -b.right[0] : dir === 'UP' ? b.up[0] : -b.up[0],
      dir === 'RIGHT' ? b.right[1] : dir === 'LEFT' ? -b.right[1] : dir === 'UP' ? b.up[1] : -b.up[1],
      dir === 'RIGHT' ? b.right[2] : dir === 'LEFT' ? -b.right[2] : dir === 'UP' ? b.up[2] : -b.up[2]
    );
    const bob = 0.045 + Math.sin(timeSec * 5.2) * 0.025;
    portalArrowGroup.position.set(
      seamPos[0] + outVec.x * bob,
      seamPos[1] + outVec.y * bob,
      seamPos[2] + outVec.z * bob
    );

    const rotZ = dir === 'UP' ? 0 : dir === 'RIGHT' ? -Math.PI / 2 : dir === 'DOWN' ? Math.PI : Math.PI / 2;
    const qRot = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), rotZ);
    portalArrowGroup.quaternion.copy(faceQuatCache.get(activeFace)!).multiply(qRot);
    portalArrowGroup.visible = true;
  };

  const triggerGoalBurst = (faceId: FaceId, coord: { col: number; row: number }) => {
    const pos = cellToLocalPos(faceId, coord.col, coord.row, gCfg.pathHeight + gCfg.pedestalHeight + 0.09, activeGridSize, H);
    burstGroup.position.set(pos[0], pos[1], pos[2]);
    burstGroup.quaternion.copy(faceQuatCache.get(faceId)!);
    burstGroup.visible = true;
    burstElapsed = 0;
    burstActive = true;
  };

  const stepGoalBurst = (dt: number) => {
    if (collectAnimFace !== null) {
      collectAnimElapsed += dt;
      if (collectAnimElapsed >= 0.62) {
        collectAnimFace = null;
        collectAnimElapsed = 0;
      }
    }
    if (!burstActive) return;
    burstElapsed += dt;
    const dur = KUP_CONFIG.timing.goalBurstDuration;
    const u = Math.min(1, burstElapsed / dur);
    const ease = 1 - Math.pow(1 - u, 3);
    for (const bp of burstParticles) {
      const dist = bp.speed * ease;
      bp.mesh.position.set(Math.cos(bp.angle) * dist, Math.sin(bp.angle) * dist, Math.sin(u * Math.PI) * 0.08);
      bp.mesh.rotation.z = bp.spin * u;
      const sc = bp.baseScale * (u < 0.25 ? u / 0.25 : 1 - (u - 0.25) / 0.75);
      bp.mesh.scale.setScalar(Math.max(0.001, sc));
    }
    if (u >= 1) {
      burstActive = false;
      burstGroup.visible = false;
    }
  };

  const clearGoalBurst = () => {
    burstActive = false;
    burstElapsed = 0;
    burstGroup.visible = false;
    collectAnimFace = null;
    collectAnimElapsed = 0;
  };

  const triggerSealCollectAnim = (faceId: FaceId, coord: { col: number; row: number }) => {
    collectAnimFace = faceId;
    collectAnimElapsed = 0;
    triggerGoalBurst(faceId, coord);
  };

  const setPedestalCoverMode = (
    mode: 'normal' | 'missing' | 'all_hidden' | 'selective',
    missingFace: FaceId | null = null,
    revealedFaces: ReadonlySet<FaceId> = new Set()
  ) => {
    pedestalCoverMode = mode;
    pedestalMissingFace = missingFace;
    pedestalRevealedFaces = revealedFaces;
  };

  const zeroScaleMat = new THREE.Matrix4().makeScale(0, 0, 0);
  const visitedFogColor = new THREE.Color(0x528f86);
  const hiddenFogColor = new THREE.Color(0x286159);
  const setFogOfWar = (
    enabled: boolean,
    activeFace: FaceId | null,
    explorerCoord: { col: number; row: number } | null,
    visitedKeys: ReadonlySet<string>,
    radius: number,
    revealAll = false
  ) => {
    if (!fogInstanced) return;
    if (!enabled || revealAll) {
      fogInstanced.visible = false;
      for (const ref of sealVisuals) ref.pedGroup.visible = true;
      return;
    }
    fogInstanced.visible = true;
    for (const ref of sealVisuals) {
      const sc = activeFaces[ref.faceId].sealCoord;
      const dist =
        activeFace === ref.faceId && explorerCoord
          ? Math.abs(sc.col - explorerCoord.col) + Math.abs(sc.row - explorerCoord.row)
          : Infinity;
      const isVisited = visitedKeys.has(`${ref.faceId}:${sc.row}:${sc.col}`);
      ref.pedGroup.visible = dist <= radius || isVisited;
    }
    const tempMat = new THREE.Matrix4();
    const shrinkMat = new THREE.Matrix4().makeScale(0.92, 0.25, 0.92);
    for (let i = 0; i < fogCellMeta.length; i++) {
      const m = fogCellMeta[i];
      const dist =
        activeFace === m.faceId && explorerCoord
          ? Math.abs(m.col - explorerCoord.col) + Math.abs(m.row - explorerCoord.row)
          : Infinity;
      const isVisited = visitedKeys.has(`${m.faceId}:${m.row}:${m.col}`);
      if (dist <= radius) {
        fogInstanced.setMatrixAt(i, zeroScaleMat);
      } else if (isVisited) {
        // Visited walkable cell shows faint flat translucent-tinted mist peek
        tempMat.copy(m.baseMatrix).multiply(shrinkMat);
        fogInstanced.setMatrixAt(i, tempMat);
        fogInstanced.setColorAt(i, visitedFogColor);
      } else {
        fogInstanced.setMatrixAt(i, m.baseMatrix);
        fogInstanced.setColorAt(i, hiddenFogColor);
      }
    }
    fogInstanced.instanceMatrix.needsUpdate = true;
    if (fogInstanced.instanceColor) fogInstanced.instanceColor.needsUpdate = true;
  };

  const setPathGlow = (
    cells: readonly { faceId: FaceId; col: number; row: number }[],
    timeSec: number
  ) => {
    if (!glowInstanced) return;
    const count = Math.min(cells.length, maxGlowInstances);
    if (count === 0) {
      glowInstanced.visible = false;
      glowInstanced.count = 0;
      return;
    }
    glowInstanced.visible = true;
    glowInstanced.count = count;
    glowMat.opacity = 0.62 + Math.sin(timeSec * 5.2) * 0.16;
    for (let i = 0; i < count; i++) {
      const c = cells[i];
      const pos = cellToLocalPos(c.faceId, c.col, c.row, gCfg.pathHeight + 0.011, activeGridSize, H);
      glowDummy.position.set(pos[0], pos[1], pos[2]);
      glowDummy.quaternion.copy(faceQuatCache.get(c.faceId)!);
      const pulse = 0.96 + Math.sin(timeSec * 4.5 - i * 0.35) * 0.05;
      glowDummy.scale.set(pulse, pulse, 1);
      glowDummy.updateMatrix();
      glowInstanced.setMatrixAt(i, glowDummy.matrix);
    }
    glowInstanced.instanceMatrix.needsUpdate = true;
  };

  const setSealVisualStates = (
    states: Record<SealId, SealStatus>,
    timeSec: number,
    hideTargetIdentity = false,
    hiddenSeal: SealId | null = null
  ) => {
    for (const ref of sealVisuals) {
      // Special Kayıp Mühür pedestal cover overrides (never leaks target location!)
      if (pedestalCoverMode === 'all_hidden') {
        ref.discMesh.material = mysteryDiscMat;
        ref.checkBadge.visible = false;
        ref.lockBadge.visible = false;
        for (const sp of ref.sparkles) sp.visible = false;
        ref.pedGroup.scale.setScalar(1.0);
        continue;
      }
      if (pedestalCoverMode === 'selective') {
        if (!pedestalRevealedFaces.has(ref.faceId)) {
          ref.discMesh.material = mysteryDiscMat;
          ref.checkBadge.visible = false;
          ref.lockBadge.visible = false;
          for (const sp of ref.sparkles) sp.visible = false;
          ref.pedGroup.scale.setScalar(1.0);
          continue;
        }
        ref.discMesh.material = ref.discMat;
      } else if (pedestalCoverMode === 'missing' && pedestalMissingFace === ref.faceId) {
        ref.discMesh.material = blankDiscMat;
        ref.checkBadge.visible = false;
        ref.lockBadge.visible = false;
        for (const sp of ref.sparkles) sp.visible = false;
        ref.pedGroup.scale.setScalar(1.0);
        continue;
      } else {
        ref.discMesh.material = ref.discMat;
      }

      let st = states[ref.seal];
      if (hideTargetIdentity && hiddenSeal === ref.seal && st === 'ACTIVE') {
        st = 'INACTIVE';
      }

      const isCollecting = collectAnimFace === ref.faceId;
      let scale = 1.0;

      if (st === 'ACTIVE') {
        ref.discMat.color.setHex(0xffffff);
        ref.discMat.opacity = 1.0;
        ref.checkBadge.visible = false;
        ref.lockBadge.visible = false;
        const pulse = 1.0 + Math.sin(timeSec * 3.8) * 0.045;
        scale = pulse;
        for (let i = 0; i < ref.sparkles.length; i++) {
          ref.sparkles[i].visible = true;
          ref.sparkles[i].scale.setScalar(0.84 + Math.sin(timeSec * 4.6 + i * 1.9) * 0.16);
        }
      } else if (st === 'COLLECTED') {
        ref.discMat.color.setHex(0xe8f9ed);
        ref.discMat.opacity = 0.96;
        ref.checkBadge.visible = true;
        ref.lockBadge.visible = false;
        for (const sp of ref.sparkles) sp.visible = false;
      } else if (st === 'LOCKED') {
        ref.discMat.color.setHex(0x9ca3af);
        ref.discMat.opacity = 0.80;
        ref.checkBadge.visible = false;
        ref.lockBadge.visible = true;
        for (const sp of ref.sparkles) sp.visible = false;
      } else {
        // INACTIVE (low-emphasis neutral disc so active targets stand out cleanly)
        ref.discMat.color.setHex(0xd8d3c8);
        ref.discMat.opacity = 0.78;
        ref.checkBadge.visible = false;
        ref.lockBadge.visible = false;
        for (const sp of ref.sparkles) sp.visible = false;
      }

      if (isCollecting) {
        const u = Math.min(1, collectAnimElapsed / 0.62);
        scale = 1.0 + Math.sin(u * Math.PI) * 0.24;
      }
      ref.pedGroup.scale.setScalar(scale);
    }
  };

  // Cube floor shadow disabled per user preference (keeps setShadowOpacity API no-op safe)
  const shadowTex = createShadowTexture();
  const shadowGeo = new THREE.PlaneGeometry(3.0, 1.32);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0,
    depthWrite: false
  });
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = gCfg.shadowY;
  shadowMesh.visible = false;
  scene.add(shadowMesh);
  disposables.push(shadowTex, shadowGeo, shadowMat);

  const setShadowOpacity = (_opacity: number) => {
    shadowMat.opacity = 0;
    shadowMesh.visible = false;
  };

  let lastWidth = 640;
  let lastHeight = 480;
  let currentQuality: QualityLevel = 'HIGH';
  const applyQualityPixelRatio = () => {
    const base = Math.min(window.devicePixelRatio || 1, 2);
    const pr =
      currentQuality === 'HIGH' ? base : currentQuality === 'MEDIUM' ? Math.min(base, 1.35) : 1.0;
    renderer.setPixelRatio(pr);
    renderer.setSize(lastWidth, lastHeight, false);
  };
  const setQualityLevel = (level: QualityLevel) => {
    if (currentQuality === level) return;
    currentQuality = level;
    applyQualityPixelRatio();
  };

  // Safe WebGL context loss / restoration handling
  const onContextLost = (e: Event) => {
    e.preventDefault();
  };
  const onContextRestored = () => {
    rebuildMaze(activeFaces, activeGridSize);
    applyQualityPixelRatio();
  };
  canvas.addEventListener('webglcontextlost', onContextLost, false);
  canvas.addEventListener('webglcontextrestored', onContextRestored, false);

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const tempRight = new THREE.Vector3();
  const tempUp = new THREE.Vector3();
  const tempFwd = new THREE.Vector3();
  const tempProj = new THREE.Vector3();
  const tempFaceUp = new THREE.Vector3();
  const tempFaceRight = new THREE.Vector3();
  const tempLook = new THREE.Vector3();
  const tempRightSide = new THREE.Vector3();
  const tempFixedUp = new THREE.Vector3();
  const tempBasis = new THREE.Matrix4();
  const tempTiltBasis = new THREE.Matrix4();
  const qParentInv = new THREE.Quaternion();
  const tiltQuat = new THREE.Quaternion();
  const faceTargetQuat = new THREE.Quaternion();
  const glowDummy = new THREE.Object3D();

  const setExplorerPose = (
    localPos: THREE.Vector3,
    localNormal: THREE.Vector3,
    localForward: THREE.Vector3,
    walkPhase: number,
    walkAmp: number,
    faceBillboardAmount: number,
    activeFaceUpLocal: THREE.Vector3,
    facingDir: Dir = 'DOWN',
    animState: ExplorerAnimState = 'IDLE',
    timeSec = 0
  ) => {
    tempUp.copy(localNormal).normalize();
    tempProj.copy(tempUp).multiplyScalar(localForward.dot(tempUp));
    tempFwd.copy(localForward).sub(tempProj);
    if (tempFwd.lengthSq() < 1e-6) {
      tempFwd.set(0, 1, 0);
    } else {
      tempFwd.normalize();
    }
    tempRight.crossVectors(tempUp, tempFwd).normalize();
    tempBasis.makeBasis(tempRight, tempUp, tempFwd);

    explorer.root.position.copy(localPos);
    explorer.root.quaternion.setFromRotationMatrix(tempBasis);

    // Smoothly tilt the explorer upright in FACE view with look direction matching movement!
    if (faceBillboardAmount > 0.001) {
      const blend = Math.min(1, faceBillboardAmount);
      tempFaceUp.copy(activeFaceUpLocal).normalize();
      tempFaceRight.crossVectors(tempFaceUp, tempUp).normalize();
      explorer.root.position.addScaledVector(tempFaceUp, -0.095 * blend);
      explorer.root.position.addScaledVector(tempUp, 0.035 * blend);

      tempLook.copy(tempUp);
      if (facingDir === 'RIGHT') {
        tempLook.multiplyScalar(0.55).addScaledVector(tempFaceRight, 0.84);
      } else if (facingDir === 'LEFT') {
        tempLook.multiplyScalar(0.55).addScaledVector(tempFaceRight, -0.84);
      } else if (facingDir === 'UP') {
        tempLook.multiplyScalar(-0.78).addScaledVector(tempFaceRight, 0.62);
      } else {
        tempLook.multiplyScalar(0.95).addScaledVector(tempFaceRight, 0.28);
      }
      tempLook.normalize();
      tempRightSide.crossVectors(tempFaceUp, tempLook).normalize();
      tempFixedUp.crossVectors(tempLook, tempRightSide).normalize();

      tempTiltBasis.makeBasis(tempRightSide, tempFixedUp, tempLook);
      qParentInv.copy(explorer.root.quaternion).invert();
      faceTargetQuat.setFromRotationMatrix(tempTiltBasis);
      faceTargetQuat.premultiply(qParentInv);
      tiltQuat.identity().slerp(faceTargetQuat, blend);
      explorer.tiltPivot.quaternion.copy(tiltQuat);
      explorer.tiltPivot.scale.setScalar(1.14 - 0.30 * blend);
    } else {
      explorer.tiltPivot.quaternion.identity();
      explorer.tiltPivot.scale.setScalar(1.14);
    }

    // Character micro-animations (zero heavy allocations, subtle & readable!)
    const swing = Math.sin(walkPhase) * 0.45 * walkAmp;
    explorer.legL.rotation.x = swing;
    explorer.legR.rotation.x = -swing;
    explorer.armL.rotation.x = -swing * 0.85;
    explorer.armR.rotation.x = swing * 0.85;
    explorer.body.position.set(0, Math.abs(Math.sin(walkPhase)) * 0.03 * walkAmp, 0);
    explorer.body.rotation.set(0, 0, Math.sin(walkPhase) * 0.055 * walkAmp);
    explorer.body.scale.set(1, 1, 1);

    if (animState === 'IDLE' || animState === 'THINKING') {
      const breathe = 1 + Math.sin(timeSec * 2.2) * 0.018;
      explorer.body.scale.set(1 / Math.sqrt(breathe), breathe, 1 / Math.sqrt(breathe));
    } else if (animState === 'COLLECTING') {
      explorer.armL.rotation.x = -1.65;
      explorer.armR.rotation.x = -1.65;
      explorer.body.position.y = 0.04;
    } else if (animState === 'CELEBRATING') {
      const hop = Math.abs(Math.sin(timeSec * 5.6)) * 0.055;
      explorer.body.position.y = hop;
      explorer.armL.rotation.x = -2.2 + Math.sin(timeSec * 8) * 0.22;
      explorer.armR.rotation.x = -2.2 - Math.sin(timeSec * 8) * 0.22;
    } else if (animState === 'BLOCKED') {
      explorer.body.position.x = Math.sin(timeSec * 36) * 0.016;
    } else if (animState === 'LANDING') {
      explorer.body.scale.set(1.06, 0.92, 1.06);
    }
  };

  const setPointerFromClient = (clientX: number, clientY: number): boolean => {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    return true;
  };

  const pickTile = (clientX: number, clientY: number): TileHitData | null => {
    if (!setPointerFromClient(clientX, clientY)) return null;
    const hits = raycaster.intersectObjects(
      facePlates.map((f) => f.mesh),
      false
    );
    if (hits.length === 0) return null;
    const hit = hits[0];
    const entry = facePlates.find((f) => f.mesh === hit.object);
    if (!entry) return null;
    // Convert world hit point back into the face plate's exact local plane coords
    const localPt = entry.mesh.worldToLocal(hit.point.clone());
    const col = Math.floor((localPt.x + H) / cellSize);
    const row = Math.floor((H - localPt.y) / cellSize);
    if (col < 0 || col >= activeGridSize || row < 0 || row >= activeGridSize) return null;
    if (activeFaces[entry.face].rows[row][col] !== '.') return null;
    return { face: entry.face, col, row };
  };

  const pickExplorer = (clientX: number, clientY: number): boolean => {
    if (!setPointerFromClient(clientX, clientY)) return false;
    return raycaster.intersectObject(expHitMesh, false).length > 0;
  };

  const pickFace = (clientX: number, clientY: number): FaceId | null => {
    if (!setPointerFromClient(clientX, clientY)) return null;
    const hits = raycaster.intersectObjects(
      facePlates.map((f) => f.mesh),
      false
    );
    if (hits.length === 0) return null;
    const entry = facePlates.find((f) => f.mesh === hits[0].object);
    return entry ? entry.face : null;
  };

  const pickPortalArrow = (clientX: number, clientY: number): Dir | null => {
    if (!portalArrowGroup.visible || !activeArrowDir) return null;
    if (!setPointerFromClient(clientX, clientY)) return null;
    return raycaster.intersectObject(arrowHitMesh, false).length > 0 ? activeArrowDir : null;
  };

  const resize = (width: number, height: number) => {
    if (width <= 0 || height <= 0) return;
    lastWidth = width;
    lastHeight = height;
    const aspect = width / height;
    const f = KUP_CONFIG.camera.frustumHalf;
    if (aspect >= 1) {
      camera.left = -f * aspect;
      camera.right = f * aspect;
      camera.top = f;
      camera.bottom = -f;
    } else {
      camera.left = -f;
      camera.right = f;
      camera.top = f / aspect;
      camera.bottom = -f / aspect;
    }
    camera.updateProjectionMatrix();
    applyQualityPixelRatio();
  };

  const render = () => {
    const camPos = camera.position;
    shadowMesh.position.set(0, gCfg.shadowY, 0);
    const horizAngle = Math.atan2(camPos.x, camPos.z);
    shadowMesh.rotation.set(-Math.PI / 2, 0, horizAngle);
    renderer.render(scene, camera);
  };

  const getStats = () => ({
    drawCalls: renderer.info.render.calls,
    triangles: renderer.info.render.triangles
  });

  const dispose = () => {
    canvas.removeEventListener('webglcontextlost', onContextLost);
    canvas.removeEventListener('webglcontextrestored', onContextRestored);
    disposeMazeGeometry();
    for (const d of disposables) {
      d.dispose();
    }
    renderer.dispose();
  };

  return {
    scene,
    camera,
    renderer,
    cubeGroup,
    shadowMesh,
    sparkleMeshes,
    rebuildMaze,
    setSealVisualStates,
    setPedestalCoverMode,
    setFogOfWar,
    setPathGlow,
    setQualityLevel,
    triggerSealCollectAnim,
    setShadowOpacity,
    setExplorerPose,
    updateAdjacentHighlights,
    updatePortalArrow,
    triggerGoalBurst,
    stepGoalBurst,
    clearGoalBurst,
    pickTile,
    pickExplorer,
    pickFace,
    pickPortalArrow,
    resize,
    render,
    getStats,
    dispose
  };
}
