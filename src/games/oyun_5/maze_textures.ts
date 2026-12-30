import * as THREE from 'three';
import type { FaceId } from './types';

function makeCanvasTex(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  repeat = false
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  tex.needsUpdate = true;
  return tex;
}

/** Deterministic PRNG (Mulberry32) so every cube face looks richly handcrafted and reproducible */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Carved warm moonstone-ivory tile top (soft bevel, celestial mineral flecks, clean contrast on cosmic void) */
export function createStoneTileTopTexture(): THREE.CanvasTexture {
  return makeCanvasTex(256, 256, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#fcfaf4');
    grad.addColorStop(0.55, '#f4efe2');
    grad.addColorStop(1, '#e7dfd0');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle carved inner stone bezel border
    const pad = 11;
    ctx.strokeStyle = 'rgba(255,255,255,0.90)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(pad, h - pad);
    ctx.lineTo(pad, pad);
    ctx.lineTo(w - pad, pad);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(138,136,158,0.34)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(w - pad, pad);
    ctx.lineTo(w - pad, h - pad);
    ctx.lineTo(pad, h - pad);
    ctx.stroke();

    // Crisp outer mortar frame
    ctx.strokeStyle = 'rgba(72,74,104,0.30)';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, w - 4, h - 4);

    // Subtle moonstone speckles & quartz flecks
    const rnd = mulberry32(9012);
    for (let i = 0; i < 60; i++) {
      const x = 14 + rnd() * (w - 28);
      const y = 14 + rnd() * (h - 28);
      const r = 1.2 + rnd() * 2.5;
      ctx.fillStyle = rnd() > 0.45
        ? `rgba(136,138,168,${0.08 + rnd() * 0.11})`
        : `rgba(255,255,255,${0.30 + rnd() * 0.25})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Two gentle hairline marble veins
    ctx.strokeStyle = 'rgba(128,130,158,0.16)';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(30, 68);
    ctx.quadraticCurveTo(72, 60, 108, 72);
    ctx.moveTo(166, 190);
    ctx.quadraticCurveTo(194, 184, 224, 198);
    ctx.stroke();

    // Subtle corner bevel accents
    ctx.fillStyle = 'rgba(108,112,144,0.12)';
    for (const [cx, cy] of [[10, 10], [w - 10, 10], [10, h - 10], [w - 10, h - 10]]) {
      ctx.beginPath();
      ctx.arc(cx, cy, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

/** Carved moonstone masonry side edge texture (2-course ashlar seams & cosmic base shadow) */
export function createStoneTileSideTexture(): THREE.CanvasTexture {
  return makeCanvasTex(256, 128, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0.00, '#ece6d8');
    g.addColorStop(0.14, '#dcd5c6');
    g.addColorStop(0.62, '#c0b8aa');
    g.addColorStop(1.00, '#8d8898');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // Sunlit top beveled lip highlight
    ctx.fillStyle = 'rgba(255,255,255,0.52)';
    ctx.fillRect(0, 0, w, 10);

    // Clean 2-course carved ashlar stone masonry seams
    ctx.strokeStyle = 'rgba(54,56,82,0.34)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.50);
    ctx.lineTo(w, h * 0.50);
    ctx.moveTo(w * 0.34, 6);
    ctx.lineTo(w * 0.34, h * 0.50);
    ctx.moveTo(w * 0.72, h * 0.50);
    ctx.lineTo(w * 0.72, h - 4);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255,255,255,0.30)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.50 + 4);
    ctx.lineTo(w, h * 0.50 + 4);
    ctx.stroke();

    // Grounded dark cosmic base rim
    ctx.fillStyle = 'rgba(24,28,54,0.36)';
    ctx.fillRect(0, h - 9, w, 9);
  });
}

/** Handcrafted warm amber timber frame texture with subtle grain & plank bevel */
export function createWoodFrameTexture(): THREE.CanvasTexture {
  return makeCanvasTex(256, 64, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#f1ba68');
    g.addColorStop(0.28, '#e3a148');
    g.addColorStop(0.75, '#ce8a34');
    g.addColorStop(1, '#ab6d24');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // Subtle organic wood grain streaks
    const rnd = mulberry32(4217);
    ctx.lineCap = 'round';
    for (let i = 0; i < 14; i++) {
      const y = 6 + rnd() * (h - 12);
      ctx.strokeStyle = i % 3 === 0
        ? 'rgba(255,232,184,0.28)'
        : 'rgba(116,68,20,0.20)';
      ctx.lineWidth = 1.6 + rnd() * 2.0;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(w * 0.3, y + (rnd() - 0.5) * 6, w * 0.7, y + (rnd() - 0.5) * 6, w, y);
      ctx.stroke();
    }

    // Crisp top bevel highlight line
    ctx.strokeStyle = 'rgba(255,244,210,0.45)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 3);
    ctx.lineTo(w, 3);
    ctx.stroke();
  }, true);
}

/** Dark handcrafted brass-riveted corner cap block texture (replaces messy overlapping corners!) */
export function createCornerCapTexture(): THREE.CanvasTexture {
  return makeCanvasTex(128, 128, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#ebb25c');
    g.addColorStop(0.6, '#d38e37');
    g.addColorStop(1, '#ae6f24');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // Inset bevel border
    ctx.strokeStyle = 'rgba(255,240,198,0.55)';
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.strokeStyle = 'rgba(78,46,16,0.45)';
    ctx.lineWidth = 5;
    ctx.strokeRect(4, 4, w - 8, h - 8);

    // Brass corner diamond rivet emblem in center
    ctx.fillStyle = '#f0cb6d';
    ctx.strokeStyle = '#5c3818';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 19, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff3be';
    ctx.beginPath();
    ctx.arc(w / 2 - 5, h / 2 - 5, 5.5, 0, Math.PI * 2);
    ctx.fill();
  });
}

/** Wooden barricade texture with X-brace & dark iron rivets for explicitly CLOSED edges */
export function createClosedGateTexture(): THREE.CanvasTexture {
  return makeCanvasTex(256, 64, (ctx, w, h) => {
    ctx.fillStyle = '#6f3e1d';
    ctx.fillRect(0, 0, w, h);

    // Subtle horizontal plank line
    ctx.strokeStyle = '#3e210e';
    ctx.lineWidth = 5;
    ctx.strokeRect(3, 3, w - 6, h - 6);

    // Diagonal warning/brace stripes
    ctx.strokeStyle = '#9c5a2d';
    ctx.lineWidth = 10;
    for (let x = -32; x < w + 32; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, h - 6);
      ctx.lineTo(x + 28, 6);
      ctx.stroke();
    }

    // Iron end brackets & rivets
    ctx.fillStyle = '#474f59';
    ctx.fillRect(4, 4, 24, h - 8);
    ctx.fillRect(w - 28, 4, 24, h - 8);
    ctx.fillStyle = '#9aa5b1';
    for (const [rx, ry] of [[16, 18], [16, h - 18], [w - 16, 18], [w - 16, h - 18]]) {
      ctx.beginPath();
      ctx.arc(rx, ry, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

/** Deep cosmic indigo-navy celestial void texture unique per cube face (constellations, starlight, nebula dust!) */
export function createTealPlateTexture(faceId: FaceId): THREE.CanvasTexture {
  const seedMap: Record<FaceId, number> = {
    TOP: 101,
    BOTTOM: 202,
    FRONT: 303,
    BACK: 404,
    LEFT: 505,
    RIGHT: 606
  };
  const rnd = mulberry32(seedMap[faceId]);

  return makeCanvasTex(1024, 1024, (ctx, w, h) => {
    // Rich cosmic indigo-navy base with subtle deep nebula glow in center
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.06, w * 0.5, h * 0.5, w * 0.72);
    bg.addColorStop(0, '#273569');
    bg.addColorStop(0.58, '#1b264f');
    bg.addColorStop(1, '#121936');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Soft celestial nebula clouds (muted violet-blue & astral cyan wisps — never loud or neon!)
    for (let i = 0; i < 16; i++) {
      const px = rnd() * w;
      const py = rnd() * h;
      const r = 65 + rnd() * 145;
      const g = ctx.createRadialGradient(px, py, 6, px, py, r);
      const tone = i % 3;
      if (tone === 0) {
        g.addColorStop(0, 'rgba(98,126,228,0.18)');
        g.addColorStop(1, 'rgba(27,38,79,0)');
      } else if (tone === 1) {
        g.addColorStop(0, 'rgba(138,104,214,0.16)');
        g.addColorStop(1, 'rgba(27,38,79,0)');
      } else {
        g.addColorStop(0, 'rgba(72,168,214,0.13)');
        g.addColorStop(1, 'rgba(27,38,79,0)');
      }
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Whisper-subtle celestial astrolabe / orbital coordinate rings & grid
    ctx.strokeStyle = 'rgba(156,184,242,0.10)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.5, w * 0.28, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.5, w * 0.42, 0, Math.PI * 2);
    ctx.stroke();

    const sub = 10;
    ctx.strokeStyle = 'rgba(140,168,224,0.08)';
    ctx.lineWidth = 2;
    for (let i = 1; i < sub; i++) {
      const pos = (i / sub) * w;
      ctx.beginPath();
      ctx.moveTo(pos, 0);
      ctx.lineTo(pos, h);
      ctx.moveTo(0, pos);
      ctx.lineTo(w, pos);
      ctx.stroke();
    }

    // Delicate golden constellation lines connecting a few bright stars
    const anchors: [number, number][] = [];
    for (let i = 0; i < 6; i++) {
      anchors.push([120 + rnd() * (w - 240), 120 + rnd() * (h - 240)]);
    }
    ctx.strokeStyle = 'rgba(255,226,150,0.22)';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([8, 8]);
    ctx.beginPath();
    for (let i = 0; i < anchors.length - 1; i++) {
      ctx.moveTo(anchors[i][0], anchors[i][1]);
      ctx.lineTo(anchors[i + 1][0], anchors[i + 1][1]);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // Twinkling starlight dots & crisp tiny 4-point celestial sparkles
    for (let i = 0; i < 72; i++) {
      const sx = 46 + rnd() * (w - 92);
      const sy = 46 + rnd() * (h - 92);
      const bright = rnd();
      if (bright > 0.84) {
        // Tiny 4-point starlight sparkle
        const sr = 6 + rnd() * 5;
        ctx.fillStyle = rnd() > 0.45 ? '#fff3c4' : '#cfe8ff';
        ctx.beginPath();
        ctx.moveTo(sx, sy - sr);
        ctx.quadraticCurveTo(sx + 1.5, sy - 1.5, sx + sr, sy);
        ctx.quadraticCurveTo(sx + 1.5, sy + 1.5, sx, sy + sr);
        ctx.quadraticCurveTo(sx - 1.5, sy + 1.5, sx - sr, sy);
        ctx.quadraticCurveTo(sx - 1.5, sy - 1.5, sx, sy - sr);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillStyle = bright > 0.45
          ? `rgba(255,244,210,${0.32 + rnd() * 0.45})`
          : `rgba(186,216,255,${0.25 + rnd() * 0.42})`;
        ctx.beginPath();
        ctx.arc(sx, sy, 1.4 + rnd() * 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Soft deep-indigo inner ambient occlusion shadow border right inside outer frame!
    const ao = 64;
    const gTop = ctx.createLinearGradient(0, 0, 0, ao);
    gTop.addColorStop(0, 'rgba(8,12,30,0.56)');
    gTop.addColorStop(1, 'rgba(8,12,30,0)');
    ctx.fillStyle = gTop;
    ctx.fillRect(0, 0, w, ao);

    const gBot = ctx.createLinearGradient(0, h, 0, h - ao);
    gBot.addColorStop(0, 'rgba(8,12,30,0.56)');
    gBot.addColorStop(1, 'rgba(8,12,30,0)');
    ctx.fillStyle = gBot;
    ctx.fillRect(0, h - ao, w, ao);

    const gLeft = ctx.createLinearGradient(0, 0, ao, 0);
    gLeft.addColorStop(0, 'rgba(8,12,30,0.56)');
    gLeft.addColorStop(1, 'rgba(8,12,30,0)');
    ctx.fillStyle = gLeft;
    ctx.fillRect(0, 0, ao, h);

    const gRight = ctx.createLinearGradient(w, 0, w - ao, 0);
    gRight.addColorStop(0, 'rgba(8,12,30,0.56)');
    gRight.addColorStop(1, 'rgba(8,12,30,0)');
    ctx.fillStyle = gRight;
    ctx.fillRect(w - ao, 0, ao, h);
  });
}

/** Refined soft glowing starlight-blue stepping-stone highlight texture for clickable adjacent tiles */
export function createMoveHighlightTexture(): THREE.CanvasTexture {
  return makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);

    // Subtle soft celestial sky-blue interior tint
    ctx.fillStyle = 'rgba(96,182,255,0.20)';
    ctx.beginPath();
    ctx.roundRect(14, 14, w - 28, h - 28, 30);
    ctx.fill();

    // Soft outer astral-blue glow frame
    ctx.strokeStyle = 'rgba(72,158,242,0.58)';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.roundRect(22, 22, w - 44, h - 44, 24);
    ctx.stroke();

    // Crisp bright starlight inner border line
    ctx.strokeStyle = 'rgba(232,246,255,0.92)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(22, 22, w - 44, h - 44, 24);
    ctx.stroke();

    // Four delicate corner star pips
    ctx.fillStyle = 'rgba(56,136,226,0.78)';
    const c = 42;
    for (const [cx, cy] of [[c, c], [w - c, c], [c, h - c], [w - c, h - c]]) {
      ctx.beginPath();
      ctx.arc(cx, cy, 7, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

/** Soft round ambient shadow ring placed cleanly under each 3D seal pedestal */
export function createPedestalShadowTexture(): THREE.CanvasTexture {
  return makeCanvasTex(128, 128, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 24, w / 2, h / 2, w * 0.48);
    g.addColorStop(0, 'rgba(67,39,17,0.34)');
    g.addColorStop(0.70, 'rgba(67,39,17,0.16)');
    g.addColorStop(1, 'rgba(67,39,17,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
}

/** Delicate hand-inked trailing cartoon ivy sprig draping cleanly down vertical stone block sides */
export function createIvySprigTexture(): THREE.CanvasTexture {
  return makeCanvasTex(128, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const ink = '#3d2410';

    // Gentle curved trailing stem starting at top edge
    ctx.strokeStyle = '#336924';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(w * 0.50, 4);
    ctx.bezierCurveTo(w * 0.42, h * 0.34, w * 0.62, h * 0.58, w * 0.48, h * 0.88);
    ctx.stroke();

    const drawLeaf = (cx: number, cy: number, rx: number, ry: number, rot: number, color: string) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rot);
      ctx.fillStyle = color;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 4.5;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(0, -ry);
      ctx.bezierCurveTo(rx, -ry * 0.45, rx, ry * 0.55, 0, ry);
      ctx.bezierCurveTo(-rx, ry * 0.55, -rx, -ry * 0.45, 0, -ry);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    };

    drawLeaf(w * 0.34, h * 0.24, 15, 20, -0.75, '#5cb844');
    drawLeaf(w * 0.66, h * 0.32, 14, 19, 0.72, '#4ba235');
    drawLeaf(w * 0.38, h * 0.54, 14, 18, -0.60, '#72cb52');
    drawLeaf(w * 0.64, h * 0.66, 12, 16, 0.65, '#4ba235');
    drawLeaf(w * 0.48, h * 0.86, 11, 15, 0.10, '#6bc54c');
  });
}
