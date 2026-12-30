import * as THREE from 'three';

export interface ExplorerRig {
  root: THREE.Group;
  tiltPivot: THREE.Group;
  body: THREE.Group;
  legL: THREE.Object3D;
  legR: THREE.Object3D;
  armL: THREE.Object3D;
  armR: THREE.Object3D;
  disposables: (THREE.BufferGeometry | THREE.Material | THREE.Texture)[];
}

/** Smooth 4-band warm cel-shading gradient for silky illustrated shading */
function createExplorerToonGradient(): THREE.DataTexture {
  const data = new Uint8Array([
    158, 158, 158, 255, // soft shadow
    208, 208, 208, 255, // mid-shadow
    244, 244, 244, 255, // clean base
    255, 255, 255, 255  // warm highlight
  ]);
  const tex = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

function makeCanvasTexture(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/** Crisp 1024×512 equirectangular face + hair map (centered at u=0.5 → +Z front after rotateY(-π/2)) */
function createHeadTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(1024, 512, (ctx, w, h) => {
    // Base warm peach skin
    ctx.fillStyle = '#fce0c4';
    ctx.fillRect(0, 0, w, h);

    // Subtle soft warm shading near chin & sides
    const skinShade = ctx.createRadialGradient(w * 0.5, h * 0.53, 40, w * 0.5, h * 0.53, 270);
    skinShade.addColorStop(0, 'rgba(255,244,230,0.35)');
    skinShade.addColorStop(0.75, 'rgba(245,196,158,0.0)');
    skinShade.addColorStop(1, 'rgba(218,154,114,0.22)');
    ctx.fillStyle = skinShade;
    ctx.fillRect(0, 0, w, h);

    // --- PAINTED BACK & SIDE HAIR (chestnut brown wrapping neatly around head) ---
    const hairGrad = ctx.createLinearGradient(0, 0, 0, h * 0.72);
    hairGrad.addColorStop(0, '#8d532b');
    hairGrad.addColorStop(0.55, '#724120');
    hairGrad.addColorStop(1, '#583016');
    ctx.fillStyle = hairGrad;

    // Crown (full wrap)
    ctx.fillRect(0, 0, w, h * 0.34);

    // Back & side hair silhouette (left u: 0..0.33, right u: 0.67..1.0)
    ctx.beginPath();
    ctx.moveTo(0, h * 0.30);
    ctx.lineTo(w * 0.285, h * 0.30);
    // Sideburn lock left side (-X)
    ctx.bezierCurveTo(w * 0.315, h * 0.38, w * 0.335, h * 0.44, w * 0.340, h * 0.51);
    ctx.quadraticCurveTo(w * 0.310, h * 0.49, w * 0.302, h * 0.43);
    ctx.lineTo(w * 0.286, h * 0.56);
    // Curve down along ear back to nape
    ctx.quadraticCurveTo(w * 0.265, h * 0.63, w * 0.20, h * 0.69);
    // Nape edge across the back
    ctx.quadraticCurveTo(w * 0.12, h * 0.73, w * 0.06, h * 0.70);
    ctx.quadraticCurveTo(w * 0.03, h * 0.74, 0, h * 0.72);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(w, h * 0.30);
    ctx.lineTo(w * 0.715, h * 0.30);
    ctx.bezierCurveTo(w * 0.685, h * 0.38, w * 0.665, h * 0.44, w * 0.660, h * 0.51);
    ctx.quadraticCurveTo(w * 0.690, h * 0.49, w * 0.698, h * 0.43);
    ctx.lineTo(w * 0.714, h * 0.56);
    ctx.quadraticCurveTo(w * 0.735, h * 0.63, w * 0.80, h * 0.69);
    ctx.quadraticCurveTo(w * 0.88, h * 0.73, w * 0.94, h * 0.70);
    ctx.quadraticCurveTo(w * 0.97, h * 0.74, w, h * 0.72);
    ctx.closePath();
    ctx.fill();

    // Subtle darker hairline stroke separating hair from peach skin
    ctx.strokeStyle = 'rgba(62,33,15,0.55)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(w * 0.285, h * 0.33);
    ctx.bezierCurveTo(w * 0.315, h * 0.38, w * 0.335, h * 0.44, w * 0.340, h * 0.51);
    ctx.moveTo(w * 0.715, h * 0.33);
    ctx.bezierCurveTo(w * 0.685, h * 0.38, w * 0.665, h * 0.44, w * 0.660, h * 0.51);
    ctx.stroke();

    // Forehead sculpted curved bangs (matching cute reference sweep!)
    ctx.fillStyle = hairGrad;
    ctx.beginPath();
    ctx.moveTo(w * 0.28, h * 0.31);
    ctx.lineTo(w * 0.72, h * 0.31);
    ctx.quadraticCurveTo(w * 0.68, h * 0.40, w * 0.615, h * 0.415);
    ctx.quadraticCurveTo(w * 0.60, h * 0.37, w * 0.575, h * 0.37);
    ctx.quadraticCurveTo(w * 0.545, h * 0.425, w * 0.495, h * 0.428);
    ctx.quadraticCurveTo(w * 0.485, h * 0.382, w * 0.462, h * 0.382);
    ctx.quadraticCurveTo(w * 0.428, h * 0.428, w * 0.375, h * 0.418);
    ctx.quadraticCurveTo(w * 0.345, h * 0.405, w * 0.31, h * 0.375);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#472712';
    ctx.lineWidth = 4.2;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // Soft hair strand highlights on bangs & back
    ctx.strokeStyle = 'rgba(182,120,72,0.42)';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    for (const [x1, y1, cx, cy, x2, y2] of [
      [w * 0.41, h * 0.33, w * 0.44, h * 0.35, w * 0.48, h * 0.39],
      [w * 0.53, h * 0.33, w * 0.56, h * 0.35, w * 0.59, h * 0.38],
      [w * 0.08, h * 0.42, w * 0.11, h * 0.52, w * 0.09, h * 0.63],
      [w * 0.90, h * 0.42, w * 0.87, h * 0.52, w * 0.89, h * 0.63]
    ]) {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo(cx, cy, x2, y2);
      ctx.stroke();
    }

    // Soft brim shadow cast cleanly across upper face (eyes completely hidden beneath hat brim!)
    const brimShadow = ctx.createLinearGradient(0, h * 0.34, 0, h * 0.56);
    brimShadow.addColorStop(0, 'rgba(66,37,18,0.42)');
    brimShadow.addColorStop(0.55, 'rgba(92,54,28,0.18)');
    brimShadow.addColorStop(1, 'rgba(92,54,28,0)');
    ctx.fillStyle = brimShadow;
    ctx.fillRect(0, h * 0.34, w, h * 0.24);

    // --- SOFT AIRBRUSHED ROSY CHEEKS (peeking gently below hat brim!) ---
    const drawCheek = (cx: number, cy: number) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1.45, 0.86);
      const g = ctx.createRadialGradient(0, 0, 4, 0, 0, 32);
      g.addColorStop(0, 'rgba(241,132,118,0.62)');
      g.addColorStop(0.55, 'rgba(241,148,134,0.30)');
      g.addColorStop(1, 'rgba(241,148,134,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, 32, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };
    drawCheek(w * 0.398, h * 0.628);
    drawCheek(w * 0.602, h * 0.628);

    // --- SUBTLE NOSE SHADOW & WARM FRIENDLY SMILE ---
    ctx.strokeStyle = 'rgba(155,96,64,0.48)';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.624, 10, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();

    // Crisp happy curved smile with tiny corner dimples
    ctx.strokeStyle = '#5a2f16';
    ctx.lineWidth = 5.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(w * 0.458, h * 0.668);
    ctx.quadraticCurveTo(w * 0.5, h * 0.710, w * 0.542, h * 0.668);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(90,47,22,0.5)';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(w * 0.453, h * 0.665);
    ctx.lineTo(w * 0.460, h * 0.660);
    ctx.moveTo(w * 0.547, h * 0.665);
    ctx.lineTo(w * 0.540, h * 0.660);
    ctx.stroke();
  });
}

/** Crisp 1024×512 pith helmet texture (seams, brass ventilation eyelets, rim stitching) */
function createHelmetTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(1024, 512, (ctx, w, h) => {
    // v=1 (y=0) is top crown, v≈0.31 (y≈0.69h) is outer rim, v=0 (y=h) is inner under-brim
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0.00, '#e8d0a0');
    grad.addColorStop(0.32, '#d8ba85');
    grad.addColorStop(0.55, '#cbab73');
    grad.addColorStop(0.64, '#e0c693');
    grad.addColorStop(0.70, '#c09d64');
    grad.addColorStop(0.76, '#a5824e');
    grad.addColorStop(1.00, '#8c6b3d');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // 6 curved radial safari dome panel seams (top down to leather hatband)
    for (let i = 0; i < 6; i++) {
      const x = (i / 6) * w;
      ctx.strokeStyle = 'rgba(110,74,38,0.46)';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h * 0.50);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,246,222,0.34)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(x + 4.5, 0);
      ctx.lineTo(x + 4.5, h * 0.50);
      ctx.stroke();
    }

    // Subtle double stitch line around upper brim near rim edge
    ctx.strokeStyle = '#7e542c';
    ctx.lineWidth = 4;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.moveTo(0, h * 0.655);
    ctx.lineTo(w, h * 0.655);
    ctx.stroke();
    ctx.setLineDash([]);

    // Crisp rim edge brown binding piping
    ctx.fillStyle = '#6f4824';
    ctx.fillRect(0, h * 0.680, w, h * 0.032);

    // 2 brass ventilation eyelets on each side of the dome (left & right profiles)
    const eyeletPositions = [w * 0.21, w * 0.29, w * 0.71, w * 0.79];
    for (const ex of eyeletPositions) {
      const ey = h * 0.30;
      ctx.fillStyle = '#5e3a1c';
      ctx.beginPath();
      ctx.arc(ex, ey, 11.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#b98d52';
      ctx.lineWidth = 4.5;
      ctx.stroke();
      ctx.fillStyle = '#2d1a0b';
      ctx.beginPath();
      ctx.arc(ex, ey, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

/** Crisp 1024×512 torso texture (turquoise crew shirt + stitched khaki open safari vest + 4 flap pockets!) */
function createTorsoTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(1024, 512, (ctx, w, h) => {
    const ink = '#6d4b26';
  // Base celestial indigo-blue shirt
  const shirtGrad = ctx.createLinearGradient(0, 0, 0, h);
  shirtGrad.addColorStop(0, '#5a8ce0');
  shirtGrad.addColorStop(0.55, '#436fc4');
  shirtGrad.addColorStop(1, '#30549e');
  ctx.fillStyle = shirtGrad;
  ctx.fillRect(0, 0, w, h);

  // Crew-neck collar band & gentle chest fold
  ctx.fillStyle = '#29488a';
    ctx.beginPath();
    ctx.ellipse(w * 0.5, 16, 125, 48, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fce0c4';
    ctx.beginPath();
    ctx.ellipse(w * 0.5, 0, 92, 42, 0, 0, Math.PI * 2);
    ctx.fill();

    // Soft shirt center crease shading
    ctx.strokeStyle = 'rgba(42,102,98,0.28)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(w * 0.46, h * 0.42);
    ctx.quadraticCurveTo(w * 0.48, h * 0.65, w * 0.47, h * 0.88);
    ctx.moveTo(w * 0.54, h * 0.52);
    ctx.quadraticCurveTo(w * 0.52, h * 0.72, w * 0.53, h * 0.90);
    ctx.stroke();

    // --- OPEN KHAKI SAFARI VEST (wraps sides & full back, leaving teal shirt front strip u: 0.41..0.59!) ---
    const vestGrad = ctx.createLinearGradient(0, 0, 0, h);
    vestGrad.addColorStop(0, '#ebd9b2');
    vestGrad.addColorStop(0.6, '#dec89a');
    vestGrad.addColorStop(1, '#cbb180');
    ctx.fillStyle = vestGrad;

    // Left vest half (0..0.415) & Right vest half (0.585..1.0)
    ctx.fillRect(0, 0, w * 0.415, h * 0.96);
    ctx.fillRect(w * 0.585, 0, w * 0.415, h * 0.96);

    // Crisp vest dark borders & stitching
    ctx.strokeStyle = ink;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(w * 0.415, 0);
    ctx.lineTo(w * 0.415, h * 0.96);
    ctx.moveTo(w * 0.585, 0);
    ctx.lineTo(w * 0.585, h * 0.96);
    ctx.moveTo(0, h * 0.96);
    ctx.lineTo(w * 0.415, h * 0.96);
    ctx.moveTo(w * 0.585, h * 0.96);
    ctx.lineTo(w, h * 0.96);
    ctx.stroke();

    // Subtle dashed stitching lines inside vest borders
    ctx.strokeStyle = 'rgba(109,75,38,0.52)';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 7]);
    ctx.beginPath();
    ctx.moveTo(w * 0.402, 0);
    ctx.lineTo(w * 0.402, h * 0.94);
    ctx.moveTo(w * 0.598, 0);
    ctx.lineTo(w * 0.598, h * 0.94);
    ctx.moveTo(0, h * 0.925);
    ctx.lineTo(w * 0.402, h * 0.925);
    ctx.moveTo(w * 0.598, h * 0.925);
    ctx.lineTo(w, h * 0.925);
    ctx.stroke();
    ctx.setLineDash([]);

    // Front folded vest lapels (V-collar accents)
    const drawLapel = (side: -1 | 1) => {
      ctx.save();
      ctx.fillStyle = '#e7d2a7';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 5;
      ctx.beginPath();
      const x0 = w * 0.5 + side * 86;
      ctx.moveTo(x0, 0);
      ctx.lineTo(x0 + side * 52, 0);
      ctx.lineTo(x0 + side * 38, h * 0.24);
      ctx.lineTo(x0, h * 0.16);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    };
    drawLapel(-1);
    drawLapel(1);

    // 4 cute buttoned safari flap pockets (2 upper chest, 2 lower cargo!)
    const drawPocket = (x: number, y: number, pw: number, ph: number) => {
      // Pocket drop shadow
      ctx.fillStyle = 'rgba(110,74,38,0.18)';
      ctx.fillRect(x + 2, y + 4, pw, ph);
      // Pocket body
      ctx.fillStyle = '#d8c08f';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.roundRect(x, y, pw, ph, 8);
      ctx.fill();
      ctx.stroke();
      // Center pleat line
      ctx.strokeStyle = 'rgba(109,75,38,0.45)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(x + pw / 2, y + ph * 0.34);
      ctx.lineTo(x + pw / 2, y + ph - 5);
      ctx.stroke();
      // Top flap
      ctx.fillStyle = '#e7d3a8';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(x - 3, y - 2, pw + 6, ph * 0.36, 6);
      ctx.fill();
      ctx.stroke();
      // Tiny dark button
      ctx.fillStyle = '#6d4421';
      ctx.beginPath();
      ctx.arc(x + pw / 2, y + ph * 0.21, 5.5, 0, Math.PI * 2);
      ctx.fill();
    };
    // Upper chest pockets
    drawPocket(w * 0.285, h * 0.29, 86, 92);
    drawPocket(w * 0.630, h * 0.29, 86, 92);
    // Lower cargo pockets
    drawPocket(w * 0.275, h * 0.61, 98, 108);
    drawPocket(w * 0.629, h * 0.61, 98, 108);

    // Subtle shoulder backpack straps wrapping front edges
    for (const sx of [w * 0.245, w * 0.720]) {
      ctx.fillStyle = '#8b5730';
      ctx.strokeStyle = '#4e2d15';
      ctx.lineWidth = 4;
      ctx.fillRect(sx, 0, 36, h * 0.56);
      ctx.strokeRect(sx, 0, 36, h * 0.56);
      // Small brass adjuster buckle
      ctx.fillStyle = '#d9b55c';
      ctx.strokeStyle = '#5c3c19';
      ctx.lineWidth = 3;
      ctx.fillRect(sx + 5, h * 0.32, 26, 18);
      ctx.strokeRect(sx + 5, h * 0.32, 26, 18);
    }
  });
}

/** Boot leather + toe seam + lace detail texture */
function createBootTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(256, 256, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#ab7340');
    grad.addColorStop(0.68, '#8f592c');
    grad.addColorStop(1, '#6f421f');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Padded ankle collar
    ctx.fillStyle = '#b9824d';
    ctx.fillRect(0, 0, w, h * 0.20);
    ctx.strokeStyle = '#523015';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.20);
    ctx.lineTo(w, h * 0.20);
    ctx.stroke();

    // Dark rubber sole line
    ctx.fillStyle = '#4d2c15';
    ctx.fillRect(0, h * 0.80, w, h * 0.20);

    // Subtle stitch along sole welt
    ctx.strokeStyle = '#d6a56d';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([7, 6]);
    ctx.beginPath();
    ctx.moveTo(0, h * 0.77);
    ctx.lineTo(w, h * 0.77);
    ctx.stroke();
    ctx.setLineDash([]);

    // Front criss-cross laces
    ctx.strokeStyle = '#e6c594';
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    for (const ly of [h * 0.31, h * 0.43, h * 0.55]) {
      ctx.beginPath();
      ctx.moveTo(w * 0.42, ly);
      ctx.lineTo(w * 0.58, ly + 12);
      ctx.moveTo(w * 0.58, ly);
      ctx.lineTo(w * 0.42, ly + 12);
      ctx.stroke();
    }
  });
}

/** Rolled khaki bedroll spiral end texture */
function createBedrollEndTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#d8be8f';
    ctx.fillRect(0, 0, w, h);
    ctx.translate(w / 2, h / 2);
    ctx.strokeStyle = '#6c4824';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let t = 0; t < Math.PI * 5.2; t += 0.14) {
      const r = 4 + t * 3.1;
      const px = Math.cos(t) * r;
      const py = Math.sin(t) * r;
      if (t === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  });
}

/** Rolled parchment treasure map texture with tiny route dashes & X mark */
function createMapTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(256, 128, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#ead49d');
    grad.addColorStop(0.5, '#f6e7bb');
    grad.addColorStop(1, '#dfc388');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle map borders & ink lines
    ctx.strokeStyle = 'rgba(130,90,46,0.55)';
    ctx.lineWidth = 4;
    ctx.strokeRect(10, 12, w - 20, h - 24);

    // Dashed route curve
    ctx.strokeStyle = '#8b5128';
    ctx.lineWidth = 4;
    ctx.setLineDash([8, 8]);
    ctx.beginPath();
    ctx.moveTo(32, h * 0.68);
    ctx.bezierCurveTo(92, h * 0.28, 152, h * 0.76, 204, h * 0.36);
    ctx.stroke();
    ctx.setLineDash([]);

    // Red-brown X marks the spot!
    ctx.strokeStyle = '#b4482e';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(198, h * 0.28);
    ctx.lineTo(216, h * 0.44);
    ctx.moveTo(216, h * 0.28);
    ctx.lineTo(198, h * 0.44);
    ctx.stroke();
  });
}

/** Warm lantern glass glow gradient */
function createLanternFlameTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(128, 128, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h * 0.56, 6, w / 2, h * 0.52, w * 0.58);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.28, '#fff7b0');
    g.addColorStop(0.62, '#ffd052');
    g.addColorStop(1, '#e8952a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // Subtle soft X cross-wire shadow over glass
    ctx.strokeStyle = 'rgba(110,68,26,0.32)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.25);
    ctx.lineTo(w, h * 0.75);
    ctx.moveTo(w, h * 0.25);
    ctx.lineTo(0, h * 0.75);
    ctx.stroke();
  });
}

/** Soft radial glow sprite texture for the lantern halo */
function createLanternHaloTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(128, 128, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(255,228,120,0.52)');
    g.addColorStop(0.45, 'rgba(255,204,88,0.22)');
    g.addColorStop(1, 'rgba(255,196,64,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
}

/**
 * High-precision sculpted 3D chibi safari explorer matching the user's illustrated reference:
 * - LatheGeometry single-piece curved pith helmet with brass eyelets, leather band & diagonal strap
 * - 1024×512 anti-aliased sphere-mapped face & chestnut hair (glossy dual-catchlight eyes, tapered brows, rosy blush)
 * - Sculpted 3D hair bangs & curved back hair volume, rounded ears with inner recess
 * - Sculpted LatheGeometry torso with 1024×512 shirt + stitched open khaki safari vest (4 flap pockets!)
 * - Rounded brown leather backpack with top flap, brass buckle, side pouch & spiral-rolled bedroll with tie straps
 * - Textured hiking boots with treaded rubber soles & criss-cross laces
 * - Rolled treasure map scroll in right hand & 3D caged glowing brass lantern in left hand
 */
export function createExplorerModel(_sharedGradient: THREE.DataTexture): ExplorerRig {
  const disposables: (THREE.BufferGeometry | THREE.Material | THREE.Texture)[] = [];

  const grad = createExplorerToonGradient();
  disposables.push(grad);

  const toon = (color: number, map?: THREE.Texture) => {
    const m = new THREE.MeshToonMaterial({
      color: map ? 0xffffff : color,
      map,
      gradientMap: grad
    });
    disposables.push(m);
    return m;
  };
  const hullMat = new THREE.MeshBasicMaterial({
    color: 0x3e2412,
    side: THREE.BackSide
  });
  disposables.push(hullMat);

  // High-res procedural textures
  const headTex = createHeadTexture();
  const helmetTex = createHelmetTexture();
  const torsoTex = createTorsoTexture();
  const bootTex = createBootTexture();
  const rollEndTex = createBedrollEndTexture();
  const mapTex = createMapTexture();
  const flameTex = createLanternFlameTexture();
  const haloTex = createLanternHaloTexture();
  disposables.push(headTex, helmetTex, torsoTex, bootTex, rollEndTex, mapTex, flameTex, haloTex);

  // Materials
  const headMat = toon(0xffffff, headTex);
  const helmetMat = toon(0xffffff, helmetTex);
  const torsoMat = toon(0xffffff, torsoTex);
  const bootMat = toon(0xffffff, bootTex);
  const mapMat = toon(0xffffff, mapTex);
  const rollEndMat = toon(0xffffff, rollEndTex);

  const helmetBandMat = toon(0x7c502a);
  const hairMat = toon(0x724120);
  const skinMat = toon(0xfce0c4);
  const earInnerMat = toon(0xeab592);
  const shirtMat = toon(0x436fc4);
  const shirtCuffMat = toon(0x5a8ce0);
  const vestTrimMat = toon(0xe3cea4);
  const shortsMat = toon(0x364978);
  const shortsCuffMat = toon(0x485e96);
  const soleMat = toon(0x4d2c15);
  const packMat = toon(0x8d5830);
  const packFlapMat = toon(0x9e663a);
  const strapMat = toon(0x6b4020);
  const brassMat = toon(0xd6b054);
  const lanternBrassMat = toon(0x8a6434);
  const rollMat = toon(0xd8be8f);
  const mapEndMat = toon(0x7c552e);

  const lampGlassMat = new THREE.MeshBasicMaterial({ map: flameTex });
  const lampHaloMat = new THREE.SpriteMaterial({
    map: haloTex,
    transparent: true,
    depthWrite: false
  });
  disposables.push(lampGlassMat, lampHaloMat);

  const root = new THREE.Group();

  // Neat soft contact shadow inside tile footprint
  const shadowGeo = new THREE.CircleGeometry(0.104, 28);
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x3b2a1c,
    transparent: true,
    opacity: 0.16,
    depthWrite: false
  });
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.scale.set(1.06, 0.86, 1);
  contactShadow.position.y = 0.004;
  root.add(contactShadow);
  disposables.push(shadowGeo, shadowMat);

  const tiltPivot = new THREE.Group();
  tiltPivot.scale.setScalar(1.16);
  root.add(tiltPivot);

  const body = new THREE.Group();
  tiltPivot.add(body);

  /** Smooth toon part with fine-liner BackSide cartoon silhouette outline */
  const addPart = (
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    pos: [number, number, number],
    hullScale = 1.045,
    rot?: [number, number, number]
  ) => {
    const grp = new THREE.Group();
    grp.position.set(...pos);
    if (rot) grp.rotation.set(...rot);
    grp.add(new THREE.Mesh(geo, mat));
    if (hullScale > 1.0) {
      const hull = new THREE.Mesh(geo, hullMat);
      hull.scale.setScalar(hullScale);
      grp.add(hull);
    }
    parent.add(grp);
    disposables.push(geo);
    return grp;
  };

  // --- LEGS: flared shorts cuff + bare calves + textured laced hiking boots ---
  const buildLeg = (side: -1 | 1): THREE.Group => {
    const hipPivot = new THREE.Group();
    hipPivot.position.set(side * 0.044, 0.098, 0);

    // Sculpted shorts leg
    const shortGeo = new THREE.CylinderGeometry(0.036, 0.041, 0.040, 20);
    addPart(hipPivot, shortGeo, shortsMat, [0, -0.012, 0], 1.065);
    // Rolled shorts cuff band
    const cuffGeo = new THREE.TorusGeometry(0.037, 0.007, 8, 18);
    cuffGeo.rotateX(Math.PI / 2);
    addPart(hipPivot, cuffGeo, shortsCuffMat, [0, -0.032, 0], 1.08);

    // Smooth bare calf
    const calfGeo = new THREE.CapsuleGeometry(0.022, 0.020, 8, 14);
    addPart(hipPivot, calfGeo, skinMat, [0, -0.048, 0], 1.09);

    // Textured hiking boot upper with rounded toe facing +Z
    const bootUpperGeo = new THREE.CapsuleGeometry(0.027, 0.032, 10, 18);
    bootUpperGeo.rotateX(Math.PI / 2);
    bootUpperGeo.rotateY(0);
    addPart(hipPivot, bootUpperGeo, bootMat, [0, -0.070, 0.013], 1.075);

    // Boot ankle cuff ring
    const collarGeo = new THREE.CylinderGeometry(0.027, 0.028, 0.014, 16);
    addPart(hipPivot, collarGeo, bootMat, [0, -0.056, -0.002], 1.08);

    // Distinct dark rubber sole trim
    const soleGeo = new THREE.CapsuleGeometry(0.0265, 0.033, 6, 14);
    soleGeo.rotateX(Math.PI / 2);
    const sole = addPart(hipPivot, soleGeo, soleMat, [0, -0.083, 0.013], 1.04);
    sole.scale.set(1.06, 0.44, 1.05);

    body.add(hipPivot);
    return hipPivot;
  };
  const legL = buildLeg(-1);
  const legR = buildLeg(1);

  // Smooth shorts pelvis / waistband
  const waistGeo = new THREE.CylinderGeometry(0.072, 0.078, 0.030, 24);
  const waist = addPart(body, waistGeo, shortsMat, [0, 0.104, 0], 1.05);
  waist.scale.set(1.05, 1.0, 0.88);

  // --- TORSO: Sculpted LatheGeometry with 1024×512 turquoise shirt + stitched open safari vest! ---
  const torsoPts = [
    new THREE.Vector2(0.002, 0.000),
    new THREE.Vector2(0.068, 0.004),
    new THREE.Vector2(0.078, 0.020),
    new THREE.Vector2(0.082, 0.052),
    new THREE.Vector2(0.078, 0.086),
    new THREE.Vector2(0.064, 0.102),
    new THREE.Vector2(0.032, 0.108),
    new THREE.Vector2(0.002, 0.110)
  ];
  const torsoGeo = new THREE.LatheGeometry(torsoPts, 32);
  torsoGeo.rotateY(Math.PI); // LatheGeometry u=0.5 starts at -Z, so rotateY(π) puts front cleanly on +Z!
  const torso = addPart(body, torsoGeo, torsoMat, [0, 0.102, 0], 1.048);
  torso.scale.set(1.04, 1.0, 0.88);

  // Subtle 3D raised open vest front lapel collars (adds real depth on side & 3/4 angles!)
  const lapelGeo = new THREE.BoxGeometry(0.020, 0.028, 0.012);
  addPart(body, lapelGeo.clone(), vestTrimMat, [-0.030, 0.198, 0.060], 1.09, [-0.26, 0.25, 0.48]);
  addPart(body, lapelGeo, vestTrimMat, [0.030, 0.198, 0.060], 1.09, [-0.26, -0.25, -0.48]);

  // Subtle neck cylinder connecting head smoothly
  const neckGeo = new THREE.CylinderGeometry(0.026, 0.030, 0.024, 16);
  addPart(body, neckGeo, skinMat, [0, 0.208, 0], 1.06);

  // --- ARMS: rolled teal sleeves + bare peach arms + map scroll & 3D caged glowing brass lantern! ---
  const buildArm = (side: -1 | 1, prop: 'map' | 'lantern'): THREE.Group => {
    const shPivot = new THREE.Group();
    shPivot.position.set(side * 0.089, 0.190, 0);
    shPivot.rotation.z = side * 0.25;

    // Rolled turquoise short sleeve + cuff ring
    const sleeveGeo = new THREE.CylinderGeometry(0.029, 0.032, 0.034, 18);
    addPart(shPivot, sleeveGeo, shirtMat, [0, -0.012, 0], 1.07);
    const sleeveCuffGeo = new THREE.TorusGeometry(0.030, 0.006, 8, 16);
    sleeveCuffGeo.rotateX(Math.PI / 2);
    addPart(shPivot, sleeveCuffGeo, shirtCuffMat, [0, -0.029, 0], 1.09);

    // Smooth forearm
    const armGeo = new THREE.CapsuleGeometry(0.020, 0.044, 8, 14);
    addPart(shPivot, armGeo, skinMat, [0, -0.048, 0.004], 1.09);

    // Cute rounded hand with subtle thumb
    const handGeo = new THREE.SphereGeometry(0.023, 16, 12);
    addPart(shPivot, handGeo, skinMat, [0, -0.076, 0.008], 1.09);
    const thumbGeo = new THREE.SphereGeometry(0.009, 10, 8);
    addPart(shPivot, thumbGeo, skinMat, [side * -0.014, -0.072, 0.020], 1.12);

    if (prop === 'map') {
      // Rolled parchment treasure map scroll in right hand (-X)
      const scroll = new THREE.Group();
      scroll.position.set(-0.006, -0.078, 0.024);
      scroll.rotation.set(0.32, 0.18, 0.86);

      const mapGeo = new THREE.CylinderGeometry(0.017, 0.016, 0.132, 18);
      mapGeo.rotateZ(Math.PI / 2);
      addPart(scroll, mapGeo, mapMat, [0, 0, 0], 1.10);

      // Tiny recessed spiral parchment ends
      const endGeo = new THREE.CircleGeometry(0.0125, 14);
      const endL = new THREE.Mesh(endGeo, mapEndMat);
      endL.rotation.y = -Math.PI / 2;
      endL.position.x = -0.067;
      const endR = new THREE.Mesh(endGeo, mapEndMat);
      endR.rotation.y = Math.PI / 2;
      endR.position.x = 0.067;
      scroll.add(endL, endR);
      disposables.push(endGeo);
      shPivot.add(scroll);
    } else {
      // True 3D caged warm brass explorer lantern hanging from left hand (+X)
      const lantern = new THREE.Group();
      lantern.position.set(0.016, -0.106, 0.024);

      // Curved wire bail handle
      const handleGeo = new THREE.TorusGeometry(0.024, 0.0032, 8, 16, Math.PI);
      addPart(lantern, handleGeo, lanternBrassMat, [0, 0.026, 0], 1.25);

      // Top finial ring + dome cap + flared chimney rim
      const topKnobGeo = new THREE.SphereGeometry(0.007, 10, 8);
      addPart(lantern, topKnobGeo, lanternBrassMat, [0, 0.036, 0], 1.15);
      const capGeo = new THREE.CylinderGeometry(0.011, 0.024, 0.016, 16);
      addPart(lantern, capGeo, lanternBrassMat, [0, 0.025, 0], 1.10);
      const rimGeo = new THREE.CylinderGeometry(0.027, 0.027, 0.006, 16);
      addPart(lantern, rimGeo, lanternBrassMat, [0, 0.016, 0], 1.10);

      // Stepped bottom oil reservoir base
      const baseTopGeo = new THREE.CylinderGeometry(0.023, 0.027, 0.012, 16);
      addPart(lantern, baseTopGeo, lanternBrassMat, [0, -0.030, 0], 1.10);
      const baseFootGeo = new THREE.CylinderGeometry(0.027, 0.025, 0.007, 16);
      addPart(lantern, baseFootGeo, lanternBrassMat, [0, -0.038, 0], 1.10);

      // Glowing flame-painted glass cylinder
      const glassGeo = new THREE.CylinderGeometry(0.019, 0.018, 0.042, 16);
      const glass = new THREE.Mesh(glassGeo, lampGlassMat);
      glass.position.set(0, -0.006, 0);
      lantern.add(glass);
      disposables.push(glassGeo);

      // 4 slender vertical brass guard bars wrapping glass!
      const barGeo = new THREE.CylinderGeometry(0.0024, 0.0024, 0.044, 6);
      for (let i = 0; i < 4; i++) {
        const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const bar = new THREE.Mesh(barGeo, lanternBrassMat);
        bar.position.set(Math.cos(ang) * 0.022, -0.006, Math.sin(ang) * 0.022);
        lantern.add(bar);
      }
      disposables.push(barGeo);

      // Soft warm radial bloom sprite (always faces camera softly!)
      const halo = new THREE.Sprite(lampHaloMat);
      halo.scale.set(0.145, 0.145, 1);
      halo.position.set(0, -0.005, 0);
      lantern.add(halo);

      shPivot.add(lantern);
    }

    body.add(shPivot);
    return shPivot;
  };
  const armL = buildArm(-1, 'map');
  const armR = buildArm(1, 'lantern');

  // --- BROWN LEATHER BACKPACK + FLAP + BUCKLE + SIDE POUCH + SPIRAL BEDROLL (-Z) ---
  const mkRoundedRectShape = (hw: number, hh: number, r: number) => {
    const s = new THREE.Shape();
    s.moveTo(-hw + r, -hh);
    s.lineTo(hw - r, -hh);
    s.quadraticCurveTo(hw, -hh, hw, -hh + r);
    s.lineTo(hw, hh - r);
    s.quadraticCurveTo(hw, hh, hw - r, hh);
    s.lineTo(-hw + r, hh);
    s.quadraticCurveTo(-hw, hh, -hw, hh - r);
    s.lineTo(-hw, -hh + r);
    s.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
    return s;
  };

  // Main beveled pack body
  const packGeo = new THREE.ExtrudeGeometry(mkRoundedRectShape(0.056, 0.062, 0.022), {
    depth: 0.048,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.009,
    bevelSegments: 4
  });
  packGeo.center();
  addPart(body, packGeo, packMat, [0, 0.138, -0.082], 1.055);

  // Curved top closing flap
  const flapGeo = new THREE.ExtrudeGeometry(mkRoundedRectShape(0.055, 0.026, 0.012), {
    depth: 0.016,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.004,
    bevelSegments: 2
  });
  flapGeo.center();
  addPart(body, flapGeo, packFlapMat, [0, 0.172, -0.112], 1.06, [0.10, 0, 0]);

  // Center leather strap + brass buckle on rear of pack
  const packStrapGeo = new THREE.BoxGeometry(0.015, 0.050, 0.010);
  addPart(body, packStrapGeo, strapMat, [0, 0.148, -0.120], 1.08);
  const buckleGeo = new THREE.BoxGeometry(0.020, 0.015, 0.012);
  addPart(body, buckleGeo, brassMat, [0, 0.128, -0.122], 1.09);

  // Side pouch pockets on backpack
  const pouchGeo = new THREE.ExtrudeGeometry(mkRoundedRectShape(0.016, 0.028, 0.008), {
    depth: 0.028,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 2
  });
  pouchGeo.center();
  addPart(body, pouchGeo.clone(), packFlapMat, [-0.068, 0.126, -0.084], 1.07);
  addPart(body, pouchGeo, packFlapMat, [0.068, 0.126, -0.084], 1.07);

  // Rolled khaki bedroll on top of backpack with spiral end caps & 2 dark leather tie straps!
  const rollGeo = new THREE.CylinderGeometry(0.024, 0.024, 0.126, 20);
  rollGeo.rotateZ(Math.PI / 2);
  addPart(body, rollGeo, rollMat, [0, 0.200, -0.088], 1.065);

  const rollEndGeo = new THREE.CircleGeometry(0.023, 18);
  const reL = new THREE.Mesh(rollEndGeo, rollEndMat);
  reL.rotation.y = -Math.PI / 2;
  reL.position.set(-0.064, 0.200, -0.088);
  const reR = new THREE.Mesh(rollEndGeo, rollEndMat);
  reR.rotation.y = Math.PI / 2;
  reR.position.set(0.064, 0.200, -0.088);
  body.add(reL, reR);
  disposables.push(rollEndGeo);

  const tieGeo = new THREE.TorusGeometry(0.025, 0.0045, 6, 16);
  tieGeo.rotateY(Math.PI / 2);
  addPart(body, tieGeo.clone(), strapMat, [-0.036, 0.200, -0.088], 1.08);
  addPart(body, tieGeo, strapMat, [0.036, 0.200, -0.088], 1.08);

  // --- CHIBI HEAD (40×32 sphere with crisp 1024×512 painted eyes, brows, blush, smile & hair!) ---
  const headCenterY = 0.296;
  const headR = 0.114;
  const headGeo = new THREE.SphereGeometry(headR, 40, 32);
  headGeo.rotateY(-Math.PI / 2); // puts u=0.5 center cleanly on +Z front!
  addPart(body, headGeo, headMat, [0, headCenterY, 0], 1.042);

  // Cute tiny 3D button nose protruding gently on the face curve (soft warm shadow, no harsh dark ring!)
  const noseGeo = new THREE.SphereGeometry(0.010, 12, 10);
  const nose = addPart(body, noseGeo, skinMat, [0, headCenterY - 0.025, 0.111], 1.0);
  nose.scale.set(1.22, 0.80, 0.65);

  // Sculpted rounded ears with warm inner ear recess
  const earGeo = new THREE.SphereGeometry(0.024, 14, 12);
  const earInnerGeo = new THREE.SphereGeometry(0.012, 10, 8);
  for (const side of [-1, 1] as const) {
    const ear = addPart(body, earGeo.clone(), skinMat, [side * 0.112, headCenterY - 0.012, -0.004], 1.09);
    ear.scale.set(0.68, 1.08, 0.96);
    const inner = new THREE.Mesh(earInnerGeo, earInnerMat);
    inner.position.set(side * 0.119, headCenterY - 0.012, 0.001);
    inner.scale.set(0.45, 0.72, 0.65);
    body.add(inner);
  }
  disposables.push(earInnerGeo);

  // Subtle 3D chestnut hair locks for crisp silhouette under the brim on sides & nape!
  const backHairGeo = new THREE.SphereGeometry(headR + 0.0045, 28, 16, Math.PI * 0.56, Math.PI * 0.88, Math.PI * 0.24, Math.PI * 0.54);
  backHairGeo.rotateY(Math.PI / 2);
  addPart(body, backHairGeo, hairMat, [0, headCenterY + 0.002, -0.004], 1.04);

  // --- SCULPTED EXPLORER PITH HELMET PULLED LOW OVER EYES (hiding upper face cleanly from every angle!) ---
  const hatPivot = new THREE.Group();
  hatPivot.position.set(0, headCenterY + 0.016, 0.002);
  hatPivot.rotation.x = 0.09; // tilted gently forward so the wide brim covers eyes completely!

  const helmetPts = [
    // Start inside bottom → outer rim → curve up to top crown so LatheGeometry normals face OUTWARD!
    new THREE.Vector2(0.002, 0.006),
    new THREE.Vector2(0.130, 0.002),
    new THREE.Vector2(0.168, -0.016),
    new THREE.Vector2(0.192, -0.028),
    new THREE.Vector2(0.195, -0.022),
    // Smooth curved brim flaring into classic pith dome!
    new THREE.Vector2(0.172, -0.008),
    new THREE.Vector2(0.146, 0.006),
    new THREE.Vector2(0.133, 0.016),
    new THREE.Vector2(0.128, 0.044),
    new THREE.Vector2(0.116, 0.082),
    new THREE.Vector2(0.088, 0.118),
    new THREE.Vector2(0.044, 0.140),
    new THREE.Vector2(0.002, 0.146)
  ];
  const helmetGeo = new THREE.LatheGeometry(helmetPts, 44);
  helmetGeo.rotateY(Math.PI);
  const helmet = addPart(hatPivot, helmetGeo, helmetMat, [0, 0, 0], 1.036);
  helmet.scale.set(0.98, 1.0, 1.09);

  // Classic dark-brown leather hatband hugging dome-brim base
  const bandGeo = new THREE.CylinderGeometry(0.131, 0.136, 0.026, 38);
  const band = addPart(hatPivot, bandGeo, helmetBandMat, [0, 0.026, 0], 1.042);
  band.scale.set(0.985, 1.0, 1.095);

  // Subtle folded darker ribbon ridge right along front band base
  const ridgeGeo = new THREE.CylinderGeometry(0.136, 0.138, 0.006, 38);
  const ridge = addPart(hatPivot, ridgeGeo, strapMat, [0, 0.013, 0], 1.03);
  ridge.scale.set(0.987, 1.0, 1.097);

  // Top pith helmet finial button
  const knobGeo = new THREE.SphereGeometry(0.022, 16, 12);
  const knob = addPart(hatPivot, knobGeo, helmetMat, [0, 0.147, 0], 1.07);
  knob.scale.set(1.18, 0.56, 1.18);

  body.add(hatPivot);

  return { root, tiltPivot, body, legL, legR, armL, armR, disposables };
}
