import * as THREE from 'three';

export interface ProceduralTextureSet {
  woodFloor: THREE.CanvasTexture;
  tileFloor: THREE.CanvasTexture;
  concreteFloor: THREE.CanvasTexture;
  asphalt: THREE.CanvasTexture;
  safeZone: THREE.CanvasTexture;
  wallPlaster: THREE.CanvasTexture;
  grassDry: THREE.CanvasTexture;
  dirtRoad: THREE.CanvasTexture;
  forecourtTile: THREE.CanvasTexture;
  bumpNoise: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  smokePuff: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
  repeat = true,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = anisotropy;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  const aniso = Math.min(8, Math.max(1, maxAnisotropy));

  // 1. Warm oak plank wood floor
  const [woodC, woodCtx] = makeCanvas(256, 256);
  woodCtx.fillStyle = '#5c4738';
  woodCtx.fillRect(0, 0, 256, 256);
  const plankH = 32;
  for (let row = 0; row < 8; row++) {
    const shade = (row % 3) * 7 - 7;
    woodCtx.fillStyle = `rgb(${94 + shade}, ${72 + shade}, ${56 + shade})`;
    woodCtx.fillRect(0, row * plankH, 256, plankH - 1);
    woodCtx.fillStyle = 'rgba(28, 18, 12, 0.35)';
    woodCtx.fillRect(0, (row + 1) * plankH - 2, 256, 2);
    const seamX = ((row * 97) % 200) + 28;
    woodCtx.fillRect(seamX, row * plankH, 2, plankH);
    // Subtle grain streaks
    woodCtx.strokeStyle = 'rgba(255, 232, 204, 0.06)';
    woodCtx.lineWidth = 1;
    for (let g = 0; g < 4; g++) {
      woodCtx.beginPath();
      woodCtx.moveTo(0, row * plankH + 6 + g * 6);
      woodCtx.lineTo(256, row * plankH + 8 + g * 6);
      woodCtx.stroke();
    }
  }
  const woodFloor = finalizeTexture(woodC, true, aniso);

  // 2. Ceramic kitchen/bathroom tile
  const [tileC, tileCtx] = makeCanvas(256, 256);
  tileCtx.fillStyle = '#33414e';
  tileCtx.fillRect(0, 0, 256, 256);
  const step = 64;
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      tileCtx.fillStyle = (x + y) % 2 === 0 ? '#4d5c6b' : '#435260';
      tileCtx.fillRect(x * step + 2, y * step + 2, step - 4, step - 4);
    }
  }
  const tileFloor = finalizeTexture(tileC, true, aniso);

  // 3. Honed concrete (hallway / porch / utility)
  const [concC, concCtx] = makeCanvas(256, 256);
  concCtx.fillStyle = '#474d56';
  concCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 600; i++) {
    const px = (i * 73) % 256;
    const py = (i * 139) % 256;
    concCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.06)';
    concCtx.fillRect(px, py, 3, 3);
  }
  concCtx.strokeStyle = 'rgba(15, 23, 42, 0.25)';
  concCtx.lineWidth = 2;
  concCtx.strokeRect(1, 1, 254, 254);
  const concreteFloor = finalizeTexture(concC, true, aniso);

  // 4. Nocturnal exterior tarmac / lawn ground
  const [aspC, aspCtx] = makeCanvas(256, 256);
  aspCtx.fillStyle = '#1b232e';
  aspCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) {
    const px = (i * 53) % 256;
    const py = (i * 101) % 256;
    aspCtx.fillStyle = i % 3 === 0 ? 'rgba(148,163,184,0.05)' : 'rgba(0,0,0,0.08)';
    aspCtx.fillRect(px, py, 2, 2);
  }
  const asphalt = finalizeTexture(aspC, true, aniso);

  // 5. Safe zone staging tarmac with emerald safety framing
  const [safeC, safeCtx] = makeCanvas(256, 256);
  safeCtx.fillStyle = '#172c24';
  safeCtx.fillRect(0, 0, 256, 256);
  safeCtx.strokeStyle = 'rgba(52, 211, 153, 0.22)';
  safeCtx.lineWidth = 4;
  safeCtx.strokeRect(4, 4, 248, 248);
  safeCtx.strokeStyle = 'rgba(52, 211, 153, 0.1)';
  safeCtx.lineWidth = 8;
  for (let i = -256; i < 512; i += 48) {
    safeCtx.beginPath();
    safeCtx.moveTo(i, 0);
    safeCtx.lineTo(i + 256, 256);
    safeCtx.stroke();
  }
  const safeZone = finalizeTexture(safeC, true, aniso);

  // 6. Architectural stucco/masonry wall finish
  const [wallC, wallCtx] = makeCanvas(256, 256);
  wallCtx.fillStyle = '#cbd5e1';
  wallCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1000; i++) {
    const px = (i * 89) % 256;
    const py = (i * 151) % 256;
    wallCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.07)';
    wallCtx.fillRect(px, py, 3, 2);
  }
  const wallPlaster = finalizeTexture(wallC, true, aniso);

  // 7. Linear grayscale micro-relief bump map
  const [bumpC, bumpCtx] = makeCanvas(128, 128);
  bumpCtx.fillStyle = '#808080';
  bumpCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 800; i++) {
    const px = (i * 37) % 128;
    const py = (i * 71) % 128;
    const v = 110 + ((i * 29) % 36);
    bumpCtx.fillStyle = `rgb(${v},${v},${v})`;
    bumpCtx.fillRect(px, py, 2, 2);
  }
  const bumpNoise = finalizeTexture(bumpC, false, aniso);

  // 8. Soft radial contact shadow disc
  const [shC, shCtx] = makeCanvas(128, 128);
  const shGrad = shCtx.createRadialGradient(64, 64, 6, 64, 64, 60);
  shGrad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  shGrad.addColorStop(0.55, 'rgba(0, 0, 0, 0.35)');
  shGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  shCtx.fillStyle = shGrad;
  shCtx.fillRect(0, 0, 128, 128);
  const contactShadow = finalizeTexture(shC, false, 1, false);

  // 9. Soft volumetric smoke puff sprite
  const [smC, smCtx] = makeCanvas(128, 128);
  const smGrad = smCtx.createRadialGradient(64, 64, 8, 64, 64, 60);
  smGrad.addColorStop(0, 'rgba(210, 218, 226, 0.85)');
  smGrad.addColorStop(0.5, 'rgba(110, 122, 138, 0.5)');
  smGrad.addColorStop(1, 'rgba(40, 48, 58, 0)');
  smCtx.fillStyle = smGrad;
  smCtx.fillRect(0, 0, 128, 128);
  const smokePuff = finalizeTexture(smC, true, 1, false);

  // 10. Dry rural savanna / pasture grass (organic golden-olive meadow without regular tiling rows)
  const [gdC, gdCtx] = makeCanvas(256, 256);
  gdCtx.fillStyle = '#5a582f';
  gdCtx.fillRect(0, 0, 256, 256);
  const hash = (n: number) => {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  };
  for (let i = 0; i < 65; i++) {
    const cx = hash(i * 3 + 1) * 256;
    const cy = hash(i * 3 + 2) * 256;
    const rad = 18 + hash(i * 3 + 3) * 34;
    gdCtx.fillStyle =
      i % 3 === 0
        ? 'rgba(138, 126, 58, 0.16)'
        : i % 3 === 1
          ? 'rgba(72, 92, 42, 0.16)'
          : 'rgba(105, 80, 44, 0.14)';
    for (const ox of [-256, 0, 256]) {
      for (const oy of [-256, 0, 256]) {
        gdCtx.beginPath();
        gdCtx.arc(cx + ox, cy + oy, rad, 0, Math.PI * 2);
        gdCtx.fill();
      }
    }
  }
  for (let i = 0; i < 900; i++) {
    const px = hash(i * 5 + 11) * 256;
    const py = hash(i * 5 + 17) * 256;
    const kind = i % 4;
    gdCtx.fillStyle =
      kind === 0
        ? 'rgba(176, 160, 82, 0.24)'
        : kind === 1
          ? 'rgba(76, 98, 44, 0.26)'
          : kind === 2
            ? 'rgba(116, 84, 46, 0.22)'
            : 'rgba(198, 178, 96, 0.18)';
    gdCtx.fillRect(px, py, 2 + (i % 2), 4 + (i % 3));
  }
  const grassDry = finalizeTexture(gdC, true, aniso);

  // 11. Reddish-brown rural dirt road with subtle wheel ruts & pebbles
  const [drC, drCtx] = makeCanvas(256, 256);
  drCtx.fillStyle = '#6f4b34';
  drCtx.fillRect(0, 0, 256, 256);
  drCtx.fillStyle = 'rgba(54, 34, 22, 0.26)';
  drCtx.fillRect(46, 0, 38, 256);
  drCtx.fillRect(172, 0, 38, 256);
  for (let i = 0; i < 950; i++) {
    const px = (i * 67) % 256;
    const py = (i * 113) % 256;
    drCtx.fillStyle = i % 3 === 0 ? 'rgba(180, 128, 86, 0.2)' : 'rgba(38, 22, 14, 0.18)';
    drCtx.fillRect(px, py, 3, 2);
  }
  const dirtRoad = finalizeTexture(drC, true, aniso);

  // 12. Gas station forecourt brushed concrete slab with safety grid joints & oil sheen
  const [fcC, fcCtx] = makeCanvas(256, 256);
  fcCtx.fillStyle = '#4b5563';
  fcCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 700; i++) {
    const px = (i * 61) % 256;
    const py = (i * 131) % 256;
    fcCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(15,23,42,0.08)';
    fcCtx.fillRect(px, py, 3, 3);
  }
  fcCtx.strokeStyle = 'rgba(15, 23, 42, 0.34)';
  fcCtx.lineWidth = 3;
  fcCtx.strokeRect(2, 2, 252, 252);
  fcCtx.beginPath();
  fcCtx.moveTo(128, 0);
  fcCtx.lineTo(128, 256);
  fcCtx.moveTo(0, 128);
  fcCtx.lineTo(256, 128);
  fcCtx.stroke();
  const forecourtTile = finalizeTexture(fcC, true, aniso);

  return {
    woodFloor,
    tileFloor,
    concreteFloor,
    asphalt,
    safeZone,
    wallPlaster,
    grassDry,
    dirtRoad,
    forecourtTile,
    bumpNoise,
    contactShadow,
    smokePuff,
    dispose: () => {
      woodFloor.dispose();
      tileFloor.dispose();
      concreteFloor.dispose();
      asphalt.dispose();
      safeZone.dispose();
      wallPlaster.dispose();
      grassDry.dispose();
      dirtRoad.dispose();
      forecourtTile.dispose();
      bumpNoise.dispose();
      contactShadow.dispose();
      smokePuff.dispose();
    },
  };
}

/**
 * Generates a crisp floating canvas badge sprite for room labels, callsigns, or turn event tags.
 */
export function createLabelSprite(
  text: string,
  options: {
    bg?: string;
    border?: string;
    color?: string;
    fontSize?: number;
    width?: number;
    height?: number;
    scaleX?: number;
    scaleY?: number;
  } = {},
): THREE.Sprite {
  const w = options.width ?? 256;
  const h = options.height ?? 64;
  const [canvas, ctx] = makeCanvas(w, h);

  if (options.bg) {
    ctx.fillStyle = options.bg;
    ctx.beginPath();
    ctx.roundRect(6, 6, w - 12, h - 12, 10);
    ctx.fill();
  }
  if (options.border) {
    ctx.strokeStyle = options.border;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(6, 6, w - 12, h - 12, 10);
    ctx.stroke();
  }

  ctx.font = `700 ${options.fontSize ?? 30}px "Barlow Condensed", sans-serif`;
  ctx.fillStyle = options.color ?? '#F8FAFC';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, h / 2 + 1);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;

  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(options.scaleX ?? 1.4, options.scaleY ?? 0.36, 1);
  sprite.renderOrder = 20;
  return sprite;
}
