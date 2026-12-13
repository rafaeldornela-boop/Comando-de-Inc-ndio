import * as THREE from 'three';
import { ScenarioType, TacticalGameState } from '../game/types';
import { createYardTreeModel } from './models';
import { createPropModel } from './props';
import { ProceduralTextureSet } from './textures';

export interface ScenarioVisualConfig {
  backgroundHex: number;
  fogHex: number;
  fogDensity: number;
  hemiSkyHex: number;
  hemiGroundHex: number;
  hemiIntensity: number;
  keyColorHex: number;
  keyIntensity: number;
  rimColorHex: number;
  rimIntensity: number;
  extWallHex: number;
  intWallHex: number;
  wallCapHex: number;
  exteriorFloorHex: number;
  doorHex: number;
}

export function getScenarioVisualConfig(scenarioType: ScenarioType): ScenarioVisualConfig {
  switch (scenarioType) {
    case 'comercial':
      return {
        backgroundHex: 0x131620,
        fogHex: 0x131620,
        fogDensity: 0.02,
        hemiSkyHex: 0xfde68a,
        hemiGroundHex: 0x3b2f2f,
        hemiIntensity: 0.9,
        keyColorHex: 0xffe8c2,
        keyIntensity: 1.5,
        rimColorHex: 0x93c5fd,
        rimIntensity: 0.55,
        extWallHex: 0xb88b6a, // Warm commercial terracotta/cream plaster
        intWallHex: 0xd6cab8,
        wallCapHex: 0x2c2420,
        exteriorFloorHex: 0x383c44, // Sidewalk / urban concrete
        doorHex: 0x9a3412,
      };
    case 'industrial':
      return {
        backgroundHex: 0x090e15,
        fogHex: 0x090e15,
        fogDensity: 0.023,
        hemiSkyHex: 0x7dd3fc,
        hemiGroundHex: 0x1e252d,
        hemiIntensity: 0.85,
        keyColorHex: 0xe2eefc,
        keyIntensity: 1.48,
        rimColorHex: 0x38bdf8,
        rimIntensity: 0.68,
        extWallHex: 0x566475, // Corrugated industrial steel grey
        intWallHex: 0x7c8a99,
        wallCapHex: 0x18212d,
        exteriorFloorHex: 0x2a313b, // Concrete industrial yard
        doorHex: 0x475569,
      };
    case 'apartamento':
      return {
        backgroundHex: 0x0e1522,
        fogHex: 0x0e1522,
        fogDensity: 0.02,
        hemiSkyHex: 0xa5b4fc,
        hemiGroundHex: 0x2b303a,
        hemiIntensity: 0.9,
        keyColorHex: 0xfef0d6,
        keyIntensity: 1.48,
        rimColorHex: 0x60a5fa,
        rimIntensity: 0.56,
        extWallHex: 0xa69f92, // Warm urban concrete/sandstone condo facade
        intWallHex: 0xcbd2d9,
        wallCapHex: 0x232d3b,
        exteriorFloorHex: 0x374151, // Condo paved alameda
        doorHex: 0x854d27,
      };
    case 'posto':
      return {
        backgroundHex: 0x0b121b,
        fogHex: 0x0b121b,
        fogDensity: 0.019,
        hemiSkyHex: 0xbae6fd,
        hemiGroundHex: 0x262c36,
        hemiIntensity: 0.96,
        keyColorHex: 0xf0f9ff, // Crisp bright forecourt canopy LED ambiance
        keyIntensity: 1.58,
        rimColorHex: 0x38bdf8,
        rimIntensity: 0.62,
        extWallHex: 0xd1d5db, // Clean white/grey service station masonry
        intWallHex: 0xe2e8f0,
        wallCapHex: 0x1d4ed8, // Petrol blue architectural accent cap
        exteriorFloorHex: 0x262d38, // Highway asphalt edge
        doorHex: 0x0369a1,
      };
    case 'rural':
      return {
        backgroundHex: 0x1e1815,
        fogHex: 0x211915,
        fogDensity: 0.017, // Open countryside dusk haze
        hemiSkyHex: 0xfdba74, // Warm golden-hour / wildfire dusk sky bounce
        hemiGroundHex: 0x3d3321,
        hemiIntensity: 0.94,
        keyColorHex: 0xffe4b8,
        keyIntensity: 1.54,
        rimColorHex: 0xfb923c,
        rimIntensity: 0.54,
        extWallHex: 0xb98d68, // Rustic adobe / stucco farmhouse & barn siding
        intWallHex: 0xd6c3ab,
        wallCapHex: 0x4a2e1d,
        exteriorFloorHex: 0x484a27, // Dry olive pasture edge
        doorHex: 0x7c3f1d,
      };
    case 'sobrado':
      return {
        backgroundHex: 0x0f1624,
        fogHex: 0x0f1624,
        fogDensity: 0.017,
        hemiSkyHex: 0x93c5fd,
        hemiGroundHex: 0x2d333b,
        hemiIntensity: 0.94,
        keyColorHex: 0xfff3de,
        keyIntensity: 1.54,
        rimColorHex: 0x38bdf8,
        rimIntensity: 0.62,
        extWallHex: 0xa89f91,
        intWallHex: 0xcbd5e1,
        wallCapHex: 0x1e293b,
        exteriorFloorHex: 0x2b3644,
        doorHex: 0xb45309,
      };
    case 'residencia':
    default:
      return {
        backgroundHex: 0x0d151c,
        fogHex: 0x0d151c,
        fogDensity: 0.02,
        hemiSkyHex: 0x93c5fd,
        hemiGroundHex: 0x2a3529,
        hemiIntensity: 0.88,
        keyColorHex: 0xfff0d6,
        keyIntensity: 1.48,
        rimColorHex: 0x60a5fa,
        rimIntensity: 0.52,
        extWallHex: 0x8f99a3, // Residential plaster
        intWallHex: 0xb7c0c8,
        wallCapHex: 0x263140,
        exteriorFloorHex: 0x243a2b, // Residential lawn exterior edge
        doorHex: 0xc27828,
      };
  }
}

function addBox(
  parent: THREE.Group,
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  rotY = 0,
  castShadow = true,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.rotation.y = rotY;
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function createSignboardTexture(
  title: string,
  subtitle: string,
  bgHex: string,
  borderHex: string,
  textHex: string,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = borderHex;
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, 500, 116);

  ctx.fillStyle = textHex;
  ctx.font = '800 48px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, 50, 472);

  ctx.fillStyle = borderHex;
  ctx.font = '600 24px "Barlow Condensed", sans-serif';
  ctx.fillText(subtitle, 256, 94, 472);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createStreetlamp(height = 3.4, doubleHead = false): THREE.Group {
  const g = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.48, metalness: 0.65 });
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7, toneMapped: false });

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.075, height, 8), poleMat);
  pole.position.y = height / 2;
  pole.castShadow = true;
  g.add(pole);

  addBox(g, 0.65, 0.05, 0.05, poleMat, 0.3, height - 0.05, 0, 0, false);
  addBox(g, 0.24, 0.06, 0.12, bulbMat, 0.55, height - 0.1, 0, 0, false);

  if (doubleHead) {
    addBox(g, 0.65, 0.05, 0.05, poleMat, -0.3, height - 0.05, 0, 0, false);
    addBox(g, 0.24, 0.06, 0.12, bulbMat, -0.55, height - 0.1, 0, 0, false);
  }
  return g;
}

function createShrub(scale = 1, flowerColor?: number): THREE.Group {
  const g = new THREE.Group();
  const leafA = new THREE.MeshStandardMaterial({ color: 0x1f5133, roughness: 0.88 });
  const leafB = new THREE.MeshStandardMaterial({ color: 0x2d6a45, roughness: 0.85 });
  const m1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), leafA);
  m1.position.set(0, 0.22, 0);
  g.add(m1);
  const m2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), leafB);
  m2.position.set(0.2, 0.18, 0.08);
  g.add(m2);
  const m3 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.2, 0), leafA);
  m3.position.set(-0.18, 0.17, -0.06);
  g.add(m3);
  if (flowerColor) {
    const fMat = new THREE.MeshStandardMaterial({ color: flowerColor, roughness: 0.7 });
    for (const [fx, fy, fz] of [[0.08, 0.34, 0.12], [-0.12, 0.29, 0.1], [0.22, 0.28, -0.04]]) {
      const f = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 6), fMat);
      f.position.set(fx, fy, fz);
      g.add(f);
    }
  }
  g.scale.setScalar(scale);
  return g;
}

function createNeighborHouse(
  w: number,
  h: number,
  d: number,
  wallColor: number,
  roofColor: number,
): THREE.Group {
  const g = new THREE.Group();
  const wallMat = new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.84, metalness: 0.04 });
  const roofMat = new THREE.MeshStandardMaterial({ color: roofColor, roughness: 0.82, metalness: 0.06 });
  const winGlow = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.45,
    roughness: 0.2,
  });
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.75 });

  addBox(g, w, h, d, wallMat, 0, h / 2, 0);
  // Gabled pitched roof prism (4-sided cone rotated 45 deg stretched)
  const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.78, 1.35, 4), roofMat);
  roof.position.set(0, h + 0.67, 0);
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(w / Math.max(w, d), 1, d / Math.max(w, d));
  roof.castShadow = true;
  g.add(roof);

  // Warm illuminated windows on front face (+Z) and side face (-X)
  addBox(g, 0.72, 0.72, 0.06, winGlow, -w * 0.24, h * 0.56, d / 2 + 0.02, 0, false);
  addBox(g, 0.72, 0.72, 0.06, winGlow, w * 0.24, h * 0.56, d / 2 + 0.02, 0, false);
  addBox(g, 0.52, 1.08, 0.06, doorMat, 0, 0.54, d / 2 + 0.02, 0, false);
  addBox(g, 0.06, 0.7, 0.7, winGlow, -w / 2 - 0.02, h * 0.56, 0, 0, false);

  return g;
}

/**
 * Builds scenario-specific exterior architecture, terrain, vehicles, fencing,
 * roof cutaway details, lighting poles, and neighboring structures.
 * Placed inside `missionGroup` so switching scenarios cleanly swaps the entire 3D world.
 */
export function buildScenarioEnvironment(
  state: TacticalGameState,
  textures: ProceduralTextureSet,
): THREE.Group {
  const envGroup = new THREE.Group();
  const gridW = state.width; // 12
  const gridH = state.height; // 9
  const scenario = state.mission.scenarioType;

  if (scenario === 'residencia' || scenario === 'sobrado') {
    buildResidentialWorld(envGroup, gridW, gridH, textures);
  } else if (scenario === 'comercial') {
    buildCommercialWorld(envGroup, gridW, gridH, textures);
  } else if (scenario === 'apartamento') {
    buildApartmentWorld(envGroup, gridW, gridH, textures);
  } else if (scenario === 'posto') {
    buildGasStationWorld(envGroup, gridW, gridH, textures);
  } else if (scenario === 'rural') {
    buildRuralWorld(envGroup, gridW, gridH, textures);
  } else {
    buildIndustrialWorld(envGroup, gridW, gridH, textures);
  }

  return envGroup;
}

// ============================================================================
// 1. RESIDÊNCIA ALMEIDA — Suburban house, lawn, walls/gate, garden, garage & neighbors
// ============================================================================
function buildResidentialWorld(
  g: THREE.Group,
  gridW: number,
  gridH: number,
  textures: ProceduralTextureSet,
): void {
  const grassMat = new THREE.MeshStandardMaterial({ color: 0x203b28, roughness: 0.94, metalness: 0.02 });
  const asphaltMat = new THREE.MeshStandardMaterial({
    map: textures.asphalt,
    color: 0xffffff,
    roughness: 0.92,
    metalness: 0.04,
  });
  textures.asphalt.repeat.set(16, 16);
  const sidewalkMat = new THREE.MeshStandardMaterial({ color: 0x646e78, roughness: 0.88, metalness: 0.04 });
  const wallMasonry = new THREE.MeshStandardMaterial({ color: 0x9aa3ad, roughness: 0.84, metalness: 0.05 });
  const fenceWood = new THREE.MeshStandardMaterial({ color: 0x6b4b32, roughness: 0.86, metalness: 0.03 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.42, metalness: 0.72 });
  const roofTerracotta = new THREE.MeshStandardMaterial({ color: 0x9a3b26, roughness: 0.78, metalness: 0.06 });

  // Expansive suburban grass ground
  const outerGround = new THREE.Mesh(new THREE.PlaneGeometry(78, 78), grassMat);
  outerGround.rotation.x = -Math.PI / 2;
  outerGround.position.y = -0.14;
  outerGround.receiveShadow = true;
  g.add(outerGround);

  // Asphalt residential street along west side (-X) & south frontage (+Z)
  addBox(g, 6.2, 0.04, 62, asphaltMat, -gridW / 2 - 3.3, -0.13, 0, 0, false);
  addBox(g, 54, 0.04, 5.4, asphaltMat, 6, -0.13, gridH / 2 + 3.7, 0, false);

  // Concrete sidewalks & curbs framing the residential plot
  addBox(g, gridW + 1.6, 0.09, gridH + 1.6, sidewalkMat, 0.2, -0.105, 0.2, 0, false);
  // Concrete plot base under tiles
  addBox(g, gridW + 0.3, 0.09, gridH + 0.3, new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.86 }), 0, -0.095, 0, 0, false);

  // Dashed yellow street center lines (west & south streets)
  const dashMat = new THREE.MeshBasicMaterial({ color: 0xd9a01c, transparent: true, opacity: 0.65 });
  for (let i = -4; i <= 4; i++) {
    addBox(g, 0.14, 0.01, 0.95, dashMat, -gridW / 2 - 3.3, -0.105, i * 2.1, 0, false);
  }
  for (let i = -2; i <= 6; i++) {
    addBox(g, 1.0, 0.01, 0.14, dashMat, i * 2.2, -0.105, gridH / 2 + 3.7, 0, false);
  }

  // Front masonry perimeter wall along south sidewalk (+Z = gridH/2 + 0.55) with open iron gate!
  const frontZ = gridH / 2 + 0.55;
  addBox(g, 4.4, 0.72, 0.18, wallMasonry, -1.8, 0.28, frontZ);
  addBox(g, 4.2, 0.72, 0.18, wallMasonry, 3.8, 0.28, frontZ);
  // Gate pillars + open iron gate leaves
  addBox(g, 0.28, 0.92, 0.28, wallMasonry, 0.55, 0.38, frontZ);
  addBox(g, 0.28, 0.92, 0.28, wallMasonry, 1.6, 0.38, frontZ);
  addBox(g, 0.06, 0.74, 0.72, ironMat, 0.55, 0.34, frontZ - 0.38, 0.12);
  addBox(g, 0.06, 0.74, 0.72, ironMat, 1.6, 0.34, frontZ - 0.38, -0.12);

  // Wooden backyard & east perimeter fences
  addBox(g, 11.4, 0.84, 0.1, fenceWood, 0.9, 0.34, -gridH / 2 - 0.55);
  addBox(g, 0.1, 0.84, 9.8, fenceWood, gridW / 2 + 0.55, 0.34, 0);

  // Architectural pitched terracotta roof fascia overhang along the rear (north) cutaway edge!
  const fascia = addBox(g, 9.4, 0.16, 0.72, roofTerracotta, 0.5, 1.44, -3.55);
  fascia.rotation.x = -0.35;
  // Garage / carport side shelter next to east yard with parked family sedan
  addBox(g, 2.8, 0.04, 4.4, sidewalkMat, gridW / 2 + 2.1, -0.11, 2.2, 0, false);
  const familyCar = createPropModel('parked_car', 0, 0x2563eb);
  if (familyCar) {
    familyCar.position.set(gridW / 2 + 2.1, -0.09, 2.2);
    familyCar.rotation.y = Math.PI;
    g.add(familyCar);
  }
  // Curbside car parked across the west street
  const streetCar = createPropModel('parked_car', 1, 0x991b1b);
  if (streetCar) {
    streetCar.position.set(-gridW / 2 - 5.2, -0.11, -1.6);
    g.add(streetCar);
  }

  // Garden trees, shrubs & flowerbeds thoughtfully placed outside the grid
  const trees: Array<[number, number, number]> = [
    [7.8, -3.8, 1.1],
    [8.2, -0.6, 0.95],
    [2.6, -6.2, 1.15],
    [-2.4, -6.0, 1.0],
    [-4.8, 6.2, 0.92],
    [5.6, 6.2, 1.05],
  ];
  for (const [tx, tz, sc] of trees) {
    const t = createYardTreeModel(sc);
    t.position.set(tx, -0.13, tz);
    g.add(t);
  }

  const shrubs: Array<[number, number, number, number | undefined]> = [
    [-2.8, frontZ - 0.32, 0.9, 0xf43f5e],
    [-1.4, frontZ - 0.32, 0.85, 0xfbbf24],
    [2.5, frontZ - 0.32, 0.95, 0xf43f5e],
    [4.4, frontZ - 0.32, 0.85, 0xc084fc],
    [6.9, -2.1, 1.0, undefined],
    [-1.0, -5.2, 1.05, 0xfbbf24],
  ];
  for (const [sx, sz, sc, flower] of shrubs) {
    const sh = createShrub(sc, flower);
    sh.position.set(sx, -0.1, sz);
    g.add(sh);
  }

  // Streetlamp at residential corner
  const lamp = createStreetlamp(3.5, false);
  lamp.position.set(-gridW / 2 - 0.65, -0.11, 3.1);
  g.add(lamp);

  // Two neighboring suburban houses framing the neighborhood context
  const neighborNorth = createNeighborHouse(5.2, 2.3, 4.0, 0x6b7280, 0x7c2d12);
  neighborNorth.position.set(-0.2, -0.13, -9.2);
  g.add(neighborNorth);

  const neighborEast = createNeighborHouse(4.6, 2.2, 5.0, 0x8c7b6b, 0x5c3424);
  neighborEast.position.set(11.4, -0.13, -1.2);
  g.add(neighborEast);
}

// ============================================================================
// 2. PADARIA & MERCEARIA CENTRAL — Urban storefront, sign, awning & neighboring shops
// ============================================================================
function buildCommercialWorld(
  g: THREE.Group,
  gridW: number,
  gridH: number,
  textures: ProceduralTextureSet,
): void {
  const asphaltMat = new THREE.MeshStandardMaterial({
    map: textures.asphalt,
    color: 0xdbe2ea,
    roughness: 0.9,
    metalness: 0.05,
  });
  textures.asphalt.repeat.set(18, 18);
  const sidewalkMat = new THREE.MeshStandardMaterial({
    map: textures.tileFloor,
    color: 0xcbd5e1,
    roughness: 0.78,
    metalness: 0.06,
  });
  const awningRed = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.68, metalness: 0.05 });
  const awningCream = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.72, metalness: 0.04 });
  const facadeWarm = new THREE.MeshStandardMaterial({ color: 0xa47551, roughness: 0.8, metalness: 0.06 });
  const trimDark = new THREE.MeshStandardMaterial({ color: 0x292524, roughness: 0.55, metalness: 0.35 });

  // Urban avenue asphalt ground
  const outerGround = new THREE.Mesh(new THREE.PlaneGeometry(78, 78), asphaltMat);
  outerGround.rotation.x = -Math.PI / 2;
  outerGround.position.y = -0.14;
  outerGround.receiveShadow = true;
  g.add(outerGround);

  // Broad tiled commercial sidewalk surrounding storefront & neighbor shops
  addBox(g, gridW + 10.0, 0.1, gridH + 2.2, sidewalkMat, 2.8, -0.1, 0.3, 0, false);
  // Plot base under tactical grid
  addBox(g, gridW + 0.3, 0.09, gridH + 0.3, new THREE.MeshStandardMaterial({ color: 0x3f3a36, roughness: 0.84 }), 0, -0.095, 0, 0, false);

  // Crosswalk stripes on front commercial avenue (+Z) and west lane (-X)
  const stripeMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.7 });
  for (let i = 0; i < 6; i++) {
    addBox(g, 0.55, 0.01, 2.2, stripeMat, -2.5 + i * 1.1, -0.11, gridH / 2 + 3.0, 0, false);
  }
  const laneYellow = new THREE.MeshBasicMaterial({ color: 0xeab308, transparent: true, opacity: 0.65 });
  for (let i = -4; i <= 4; i++) {
    addBox(g, 0.14, 0.01, 1.0, laneYellow, -gridW / 2 - 3.2, -0.11, i * 2.0, 0, false);
  }

  // Commercial Front Storefront Awning (red & cream striped overhang along south facade z = +3.55)
  const awningZ = 3.72;
  for (let s = 0; s < 8; s++) {
    const stripe = addBox(
      g,
      0.72,
      0.08,
      0.72,
      s % 2 === 0 ? awningRed : awningCream,
      -3.5 + s * 0.72,
      1.36,
      awningZ,
    );
    stripe.rotation.x = 0.28;
  }

  // Illuminated "PADARIA CENTRAL" fascia signboard mounted above rear cutaway wall (readable from isometric camera!)
  const signTex = createSignboardTexture(
    'PADARIA CENTRAL',
    'PÃES · CAFÉ · MERCEARIA',
    '#451a03',
    '#fbbf24',
    '#fef3c7',
  );
  const signMat = new THREE.MeshBasicMaterial({ map: signTex, toneMapped: false });
  addBox(g, 4.8, 0.82, 0.18, trimDark, -0.2, 1.78, -3.54);
  const signFace = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 0.72), signMat);
  signFace.position.set(-0.2, 1.78, -3.44);
  g.add(signFace);

  // Outdoor sidewalk bistro tables & potted planters along the south commercial sidewalk
  for (const bx of [-3.4, -1.6, 2.6]) {
    const tbl = createPropModel('cafe_table');
    if (tbl) {
      tbl.position.set(bx, -0.05, gridH / 2 + 0.55);
      g.add(tbl);
    }
    const ch = createPropModel('chair');
    if (ch) {
      ch.position.set(bx + 0.34, -0.05, gridH / 2 + 0.55);
      ch.rotation.y = -Math.PI / 2;
      g.add(ch);
    }
  }
  for (const px of [-4.2, 4.8]) {
    const plant = createPropModel('potted_plant');
    if (plant) {
      plant.position.set(px, -0.05, gridH / 2 + 0.5);
      plant.scale.setScalar(1.25);
      g.add(plant);
    }
  }

  // Commercial delivery van parked along the avenue
  const van = new THREE.Group();
  const vanWhite = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.36, metalness: 0.25 });
  const vanStripe = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.45 });
  addBox(van, 1.2, 0.92, 2.35, vanWhite, 0, 0.62, 0);
  addBox(van, 1.22, 0.16, 2.36, vanStripe, 0, 0.48, 0, 0, false);
  addBox(van, 1.12, 0.34, 0.06, trimDark, 0, 0.76, -1.18, 0, false);
  for (const [wx, wz] of [[-0.6, -0.75], [0.6, -0.75], [-0.6, 0.75], [0.6, 0.75]]) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.12, 10), trimDark);
    wheel.position.set(wx, 0.18, wz);
    wheel.rotation.z = Math.PI / 2;
    van.add(wheel);
  }
  van.position.set(-gridW / 2 - 5.1, -0.11, 1.4);
  g.add(van);

  // Double urban streetlamps
  const lamp1 = createStreetlamp(3.7, true);
  lamp1.position.set(-gridW / 2 - 0.7, -0.05, 3.8);
  g.add(lamp1);
  const lamp2 = createStreetlamp(3.7, false);
  lamp2.position.set(gridW / 2 + 0.9, -0.05, gridH / 2 + 0.8);
  lamp2.rotation.y = Math.PI;
  g.add(lamp2);

  // Neighboring Commercial Establishment #1 (East attached storefront — "FARMÁCIA POPULAR")
  const eastShop = new THREE.Group();
  const winGlow = new THREE.MeshStandardMaterial({
    color: 0xdbeafe,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.38,
    roughness: 0.18,
  });
  addBox(eastShop, 4.6, 2.7, 7.2, facadeWarm, 0, 1.35, 0);
  addBox(eastShop, 4.8, 0.24, 7.4, trimDark, 0, 2.78, 0);
  // Wide front glass vitrine (+Z)
  addBox(eastShop, 3.4, 1.5, 0.1, winGlow, 0, 0.9, 3.6, 0, false);
  // Blue awning
  const blueAwning = addBox(eastShop, 3.8, 0.08, 0.72, new THREE.MeshStandardMaterial({ color: 0x0369a1, roughness: 0.65 }), 0, 1.85, 3.92);
  blueAwning.rotation.x = 0.25;
  const pharmTex = createSignboardTexture('FARMÁCIA 24H', 'GALERIA COMERCIAL', '#082f49', '#38bdf8', '#f0f9ff');
  const pharmFace = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.62), new THREE.MeshBasicMaterial({ map: pharmTex, toneMapped: false }));
  pharmFace.position.set(0, 2.34, 3.63);
  eastShop.add(pharmFace);
  eastShop.position.set(gridW / 2 + 3.0, -0.06, 0.1);
  g.add(eastShop);

  // Neighboring Commercial Establishment #2 (North across back service alley — "LIVRARIA & CAFÉ")
  const northShop = new THREE.Group();
  const warmWin = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.42,
    roughness: 0.2,
  });
  addBox(northShop, 8.2, 2.6, 3.4, new THREE.MeshStandardMaterial({ color: 0x6b5b4d, roughness: 0.82 }), 0, 1.3, 0);
  addBox(northShop, 8.4, 0.22, 3.6, trimDark, 0, 2.66, 0);
  addBox(northShop, 2.2, 1.2, 0.08, warmWin, -2.1, 1.0, 1.72, 0, false);
  addBox(northShop, 2.2, 1.2, 0.08, warmWin, 2.1, 1.0, 1.72, 0, false);
  northShop.position.set(0.8, -0.1, -8.4);
  g.add(northShop);

  // Rear loading area crates near back alley
  const rearCrates = createPropModel('pallet_crates');
  if (rearCrates) {
    rearCrates.position.set(3.2, -0.08, -gridH / 2 - 0.8);
    g.add(rearCrates);
  }
}

// ============================================================================
// 3. DEPÓSITO QUÍMICO VÉRTICE — Steel warehouse, loading dock, silos, pipes & substation
// ============================================================================
function buildIndustrialWorld(
  g: THREE.Group,
  gridW: number,
  gridH: number,
  textures: ProceduralTextureSet,
): void {
  const yardMat = new THREE.MeshStandardMaterial({
    map: textures.concreteFloor,
    color: 0x64748b,
    roughness: 0.9,
    metalness: 0.08,
  });
  textures.concreteFloor.repeat.set(16, 16);
  const asphaltMat = new THREE.MeshStandardMaterial({
    map: textures.asphalt,
    color: 0xb8c2cc,
    roughness: 0.92,
    metalness: 0.05,
  });
  const steelFrame = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.42, metalness: 0.72 });
  const steelLight = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.34, metalness: 0.76 });
  const safetyYellow = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.4, metalness: 0.35 });
  const hazardDark = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65, metalness: 0.3 });
  const fenceMeshMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.5,
    metalness: 0.6,
    transparent: true,
    opacity: 0.5,
  });

  // Vast industrial concrete apron
  const outerGround = new THREE.Mesh(new THREE.PlaneGeometry(78, 78), yardMat);
  outerGround.rotation.x = -Math.PI / 2;
  outerGround.position.y = -0.14;
  outerGround.receiveShadow = true;
  g.add(outerGround);

  // Heavy asphalt access road on west & south
  addBox(g, 6.4, 0.04, 62, asphaltMat, -gridW / 2 - 3.4, -0.13, 0, 0, false);
  addBox(g, 54, 0.04, 5.2, asphaltMat, 6, -0.13, gridH / 2 + 3.6, 0, false);
  // Concrete industrial foundation slab
  addBox(g, gridW + 0.44, 0.09, gridH + 0.44, hazardDark, 0, -0.095, 0, 0, false);

  // Yellow/black safety chevron markings along loading bay (+Z) & west dock
  for (let i = 0; i < 9; i++) {
    addBox(
      g,
      0.56,
      0.015,
      0.34,
      i % 2 === 0 ? safetyYellow : hazardDark,
      -3.4 + i * 0.85,
      -0.11,
      gridH / 2 + 0.42,
      0,
      false,
    );
  }

  // Cutaway Structural Steel Portal Frames & Overhead Roof Trusses along Rear North Wall (-3.5)
  for (const ix of [-3.9, -1.0, 2.0, 4.9]) {
    addBox(g, 0.18, 2.45, 0.18, steelFrame, ix, 1.2, -3.58);
  }
  // Longitudinal steel ridge beam + diagonal industrial truss accents
  addBox(g, 9.2, 0.16, 0.18, steelFrame, 0.5, 2.38, -3.58);
  addBox(g, 9.2, 0.12, 0.14, steelLight, 0.5, 1.98, -3.58);
  // Industrial Signboard "VÉRTICE QUÍMICA · SETOR B"
  const indSignTex = createSignboardTexture(
    'VÉRTICE QUÍMICA · GALPÃO B',
    'ÁREA INDUSTRIAL · PRODUTOS PERIGOSOS',
    '#18181b',
    '#eab308',
    '#f8fafc',
  );
  addBox(g, 5.2, 0.78, 0.16, hazardDark, 0.5, 2.28, -3.52);
  const indSignFace = new THREE.Mesh(
    new THREE.PlaneGeometry(5.0, 0.68),
    new THREE.MeshBasicMaterial({ map: indSignTex, toneMapped: false }),
  );
  indSignFace.position.set(0.5, 2.28, -3.43);
  g.add(indSignFace);

  // Loading Dock Frame & Corrugated Roll-up Gate housing on south warehouse facade
  addBox(g, 2.4, 0.34, 0.24, steelFrame, -1.5, 1.48, 3.55);
  for (const bx of [-2.85, -0.15]) {
    const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.68, 8), safetyYellow);
    bollard.position.set(bx, 0.24, 3.92);
    g.add(bollard);
  }

  // External Bulk Chemical Storage Silos + Overhead Yellow Pipe Bridge (North-West rear yard)
  const siloWhite = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.34, metalness: 0.52 });
  for (const sx of [-2.6, -0.5]) {
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 2.4, 16), siloWhite);
    cyl.position.set(sx, 1.1, -6.2);
    cyl.castShadow = true;
    g.add(cyl);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.74, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), siloWhite);
    dome.position.set(sx, 2.3, -6.2);
    g.add(dome);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.77, 0.77, 0.22, 16), safetyYellow);
    band.position.set(sx, 1.5, -6.2);
    g.add(band);
  }
  // Overhead industrial pipe rack connecting silos to boiler room
  const pipeHoriz = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 3.4, 10), safetyYellow);
  pipeHoriz.position.set(-1.55, 2.05, -4.9);
  pipeHoriz.rotation.x = Math.PI / 2;
  g.add(pipeHoriz);
  const pipeCross = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 2.4, 10), steelLight);
  pipeCross.position.set(-1.55, 2.05, -6.2);
  pipeCross.rotation.z = Math.PI / 2;
  g.add(pipeCross);

  // External Fenced Electrical Substation Yard (East side of depot)
  const subX = gridW / 2 + 2.6;
  addBox(g, 3.6, 0.08, 4.4, hazardDark, subX, -0.1, 1.4, 0, false);
  const tr1 = createPropModel('transformer');
  if (tr1) {
    tr1.position.set(subX - 0.5, -0.06, 0.6);
    tr1.scale.setScalar(1.45);
    g.add(tr1);
  }
  const tr2 = createPropModel('transformer');
  if (tr2) {
    tr2.position.set(subX + 0.6, -0.06, 2.2);
    tr2.scale.setScalar(1.35);
    g.add(tr2);
  }

  // Chain-link Perimeter Fencing with metal posts (East & North)
  addBox(g, 0.06, 1.25, 11.4, fenceMeshMat, gridW / 2 + 4.8, 0.5, 0.2, 0, false);
  addBox(g, 15.8, 1.25, 0.06, fenceMeshMat, 1.8, 0.5, -gridH / 2 - 3.6, 0, false);
  for (let p = -5; p <= 5; p += 2.5) {
    addBox(g, 0.08, 1.35, 0.08, steelFrame, gridW / 2 + 4.8, 0.55, p);
  }

  // Outdoor Yard Pallets, Drums & Parked Freight Trailer across west loading lane
  const yardPallet = createPropModel('pallet_crates');
  if (yardPallet) {
    yardPallet.position.set(3.4, -0.12, -5.8);
    yardPallet.scale.setScalar(1.25);
    g.add(yardPallet);
  }
  const yardDrums = createPropModel('drum_cluster');
  if (yardDrums) {
    yardDrums.position.set(5.2, -0.12, -5.4);
    yardDrums.scale.setScalar(1.3);
    g.add(yardDrums);
  }

  // Freight shipping container / trailer silhouette on far west industrial lane
  const containerBlue = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.62, metalness: 0.45 });
  addBox(g, 1.9, 1.65, 5.4, containerBlue, -gridW / 2 - 5.2, 0.72, -1.2);

  // Tall industrial floodlight towers
  const tower1 = createStreetlamp(4.4, true);
  tower1.position.set(-gridW / 2 - 0.7, -0.12, 3.6);
  g.add(tower1);
  const tower2 = createStreetlamp(4.4, true);
  tower2.position.set(gridW / 2 + 1.0, -0.12, -4.4);
  g.add(tower2);
}

// ============================================================================
// 4. CONDOMÍNIO PARQUE DAS ACÁCIAS — Residential apartment block, courtyard,
//    neighboring Bloco B tower, resident parking & acacia trees
// ============================================================================
function buildApartmentWorld(
  g: THREE.Group,
  gridW: number,
  gridH: number,
  textures: ProceduralTextureSet,
): void {
  const asphaltMat = new THREE.MeshStandardMaterial({
    map: textures.asphalt,
    color: 0xcbd5e1,
    roughness: 0.9,
    metalness: 0.04,
  });
  textures.asphalt.repeat.set(18, 18);
  const courtyardMat = new THREE.MeshStandardMaterial({
    map: textures.tileFloor,
    color: 0x94a3b8,
    roughness: 0.82,
    metalness: 0.05,
  });
  const grassStripMat = new THREE.MeshStandardMaterial({ color: 0x224a32, roughness: 0.92, metalness: 0.02 });
  const condoSand = new THREE.MeshStandardMaterial({ color: 0xb6a999, roughness: 0.82, metalness: 0.05 });
  const condoTrim = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.56, metalness: 0.35 });
  const balconyGlass = new THREE.MeshStandardMaterial({
    color: 0xbae6fd,
    roughness: 0.16,
    metalness: 0.25,
    transparent: true,
    opacity: 0.45,
  });
  const winGlow = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.46,
    roughness: 0.2,
  });
  const winDark = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.25, metalness: 0.4 });

  // Broad urban condo avenue ground
  const outerGround = new THREE.Mesh(new THREE.PlaneGeometry(82, 82), asphaltMat);
  outerGround.rotation.x = -Math.PI / 2;
  outerGround.position.y = -0.14;
  outerGround.receiveShadow = true;
  g.add(outerGround);

  // Paved condominium courtyard apron around Bloco A
  addBox(g, gridW + 3.4, 0.09, gridH + 2.8, courtyardMat, 0.8, -0.1, 0.2, 0, false);
  // Dark architectural plinth directly beneath tactical tiles
  addBox(g, gridW + 0.32, 0.09, gridH + 0.32, new THREE.MeshStandardMaterial({ color: 0x263140, roughness: 0.86 }), 0, -0.095, 0, 0, false);

  // Landscaped acacia planter strips along south & north courtyard edges
  addBox(g, 9.6, 0.16, 1.0, grassStripMat, 1.0, -0.05, gridH / 2 + 1.05, 0, false);
  addBox(g, 9.6, 0.16, 0.9, grassStripMat, 1.0, -0.05, -gridH / 2 - 1.0, 0, false);

  // Entrance porte-cochere / canopy trim over West Portaria (x=-4.1, z=0.5)
  addBox(g, 0.9, 0.14, 2.3, condoTrim, -4.35, 1.46, 0.5);
  addBox(g, 0.08, 1.5, 0.08, condoTrim, -4.72, 0.72, -0.52);
  addBox(g, 0.08, 1.5, 0.08, condoTrim, -4.72, 0.72, 1.52);

  // Cutaway condo facade fascia & signage along North wall (z = -3.55)
  addBox(g, 9.2, 0.26, 0.24, condoSand, 0.5, 1.46, -3.56);
  const condoSignTex = createSignboardTexture(
    'PARQUE DAS ACÁCIAS',
    'CONDOMÍNIO RESIDENCIAL · BLOCO A',
    '#1e293b',
    '#f59e0b',
    '#f8fafc',
  );
  addBox(g, 5.0, 0.82, 0.16, condoTrim, 0.5, 2.02, -3.56);
  const condoSignFace = new THREE.Mesh(
    new THREE.PlaneGeometry(4.8, 0.72),
    new THREE.MeshBasicMaterial({ map: condoSignTex, toneMapped: false }),
  );
  condoSignFace.position.set(0.5, 2.02, -3.47);
  g.add(condoSignFace);

  // Exposed Neighboring Multi-Story Apartment Block B (East side — clearly illustrates neighborRisk!)
  const blockB = new THREE.Group();
  addBox(blockB, 4.8, 5.2, 7.6, condoSand, 0, 2.6, 0);
  addBox(blockB, 5.0, 0.24, 7.8, condoTrim, 0, 5.28, 0);
  // Multi-story balconies & illuminated apartment windows facing west (-X) and south (+Z)
  for (let floor = 0; floor < 3; floor++) {
    const fy = 1.0 + floor * 1.55;
    for (const wz of [-2.0, 0.0, 2.0]) {
      const lit = (floor + Math.abs(wz)) % 2 === 0;
      addBox(blockB, 0.08, 0.72, 0.95, lit ? winGlow : winDark, -2.42, fy, wz, 0, false);
      addBox(blockB, 0.36, 0.08, 1.1, condoTrim, -2.56, fy - 0.38, wz);
      addBox(blockB, 0.05, 0.32, 1.08, balconyGlass, -2.72, fy - 0.18, wz, 0, false);
    }
    addBox(blockB, 1.2, 0.72, 0.08, floor === 1 ? winGlow : winDark, -1.0, fy, 3.82, 0, false);
    addBox(blockB, 1.2, 0.72, 0.08, floor !== 2 ? winGlow : winDark, 1.0, fy, 3.82, 0, false);
  }
  const bSignTex = createSignboardTexture('BLOCO B', 'DIVISA CONTÍGUA', '#1e293b', '#38bdf8', '#f8fafc');
  const bSignFace = new THREE.Mesh(
    new THREE.PlaneGeometry(2.4, 0.56),
    new THREE.MeshBasicMaterial({ map: bSignTex, toneMapped: false }),
  );
  bSignFace.position.set(0, 4.65, 3.84);
  blockB.add(bSignFace);
  blockB.position.set(gridW / 2 + 3.1, -0.06, 0.2);
  g.add(blockB);

  // Rear Condominium Block C across the northern garden lane
  const blockC = new THREE.Group();
  addBox(blockC, 9.4, 4.0, 3.6, new THREE.MeshStandardMaterial({ color: 0x8f877b, roughness: 0.85 }), 0, 2.0, 0);
  addBox(blockC, 9.6, 0.22, 3.8, condoTrim, 0, 4.08, 0);
  for (const wx of [-3.0, -1.0, 1.0, 3.0]) {
    addBox(blockC, 1.1, 0.68, 0.08, wx < 0 ? winGlow : winDark, wx, 1.5, 1.82, 0, false);
    addBox(blockC, 1.1, 0.68, 0.08, wx > 0 ? winGlow : winDark, wx, 3.0, 1.82, 0, false);
  }
  blockC.position.set(0.6, -0.1, -9.2);
  g.add(blockC);

  // Resident parking bays & parked sedans along south & west condo perimeter
  const lineMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.55 });
  for (let i = 0; i < 4; i++) {
    addBox(g, 0.08, 0.01, 2.2, lineMat, -2.2 + i * 2.0, -0.11, gridH / 2 + 3.2, 0, false);
  }
  const carColors = [0x3b82f6, 0x64748b, 0x991b1b];
  carColors.forEach((col, idx) => {
    const c = createPropModel('parked_car', idx, col);
    if (c) {
      c.position.set(-1.2 + idx * 2.0, -0.11, gridH / 2 + 3.2);
      g.add(c);
    }
  });

  // Acacia trees, ornamental planters & condo lampposts
  const treeSpots: Array<[number, number, number]> = [
    [-4.2, -5.8, 1.05],
    [4.4, -5.8, 1.1],
    [-4.6, 5.7, 0.95],
    [5.8, 5.7, 1.05],
  ];
  for (const [tx, tz, sc] of treeSpots) {
    const t = createYardTreeModel(sc);
    t.position.set(tx, -0.1, tz);
    g.add(t);
  }
  for (const sx of [-2.0, 0.2, 2.8, 4.6]) {
    const sh = createShrub(0.85, sx > 0 ? 0xfbbf24 : 0xf43f5e);
    sh.position.set(sx, 0.02, gridH / 2 + 1.05);
    g.add(sh);
  }

  const lamp1 = createStreetlamp(3.8, true);
  lamp1.position.set(-gridW / 2 - 0.8, -0.08, 3.6);
  g.add(lamp1);
  const lamp2 = createStreetlamp(3.8, false);
  lamp2.position.set(5.4, -0.08, -gridH / 2 - 1.1);
  g.add(lamp2);
}

// ============================================================================
// 5. POSTO HORIZONTE — Highway service station, cutaway overhead canopy frame,
//    illuminated fuel price totem, convenience facade & external storage tanks
// ============================================================================
function buildGasStationWorld(
  g: THREE.Group,
  gridW: number,
  gridH: number,
  textures: ProceduralTextureSet,
): void {
  const asphaltMat = new THREE.MeshStandardMaterial({
    map: textures.asphalt,
    color: 0xbec7d4,
    roughness: 0.9,
    metalness: 0.05,
  });
  textures.asphalt.repeat.set(18, 18);
  const forecourtApronMat = new THREE.MeshStandardMaterial({
    map: textures.forecourtTile,
    color: 0xb8c4d0,
    roughness: 0.78,
    metalness: 0.08,
  });
  const canopyBlue = new THREE.MeshStandardMaterial({ color: 0x0369a1, roughness: 0.38, metalness: 0.45 });
  const canopyYellow = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.36, metalness: 0.38 });
  const canopyWhite = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.36, metalness: 0.32 });
  const steelCol = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.42, metalness: 0.68 });
  const ledStrip = new THREE.MeshBasicMaterial({ color: 0xe0f2fe, toneMapped: false });

  // Expansive highway asphalt ground
  const outerGround = new THREE.Mesh(new THREE.PlaneGeometry(84, 84), asphaltMat);
  outerGround.rotation.x = -Math.PI / 2;
  outerGround.position.y = -0.14;
  outerGround.receiveShadow = true;
  g.add(outerGround);

  // Concrete service station apron under and around forecourt
  addBox(g, gridW + 3.2, 0.08, gridH + 1.8, forecourtApronMat, 0.6, -0.105, 0.0, 0, false);
  // Base slab under tactical grid
  addBox(g, gridW + 0.3, 0.09, gridH + 0.3, new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.84 }), 0, -0.095, 0, 0, false);

  // Highway dashed yellow centerline & white edge lane along south (+Z) & west (-X)
  const yellowLine = new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.72 });
  const whiteLine = new THREE.MeshBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.6 });
  addBox(g, 52, 0.012, 0.14, whiteLine, 2, -0.11, gridH / 2 + 1.8, 0, false);
  for (let i = -4; i <= 7; i++) {
    addBox(g, 1.3, 0.012, 0.14, yellowLine, i * 2.6, -0.11, gridH / 2 + 3.8, 0, false);
  }
  for (let i = -4; i <= 4; i++) {
    addBox(g, 0.14, 0.012, 1.1, yellowLine, -gridW / 2 - 3.3, -0.11, i * 2.2, 0, false);
  }

  // CUTAWAY ELEVATED GAS STATION CANOPY FRAME
  // Perimeter pillars & architectural fascia beam ONLY at the rear/sides of forecourt — open top so isometric camera NEVER clips or occludes gameplay!
  // Forecourt spans x=2..7 (wx=-3.5..+1.5) and y=4..7 (wz=0..+3.0). Place canopy support pillars cleanly at outer corners!
  const pillarPositions: Array<[number, number]> = [
    [-3.7, 0.1],
    [1.8, 0.1],
    [-3.7, 3.65],
    [1.8, 3.65],
  ];
  for (const [px, pz] of pillarPositions) {
    addBox(g, 0.22, 2.55, 0.22, canopyWhite, px, 1.24, pz);
    addBox(g, 0.26, 0.36, 0.26, canopyYellow, px, 0.18, pz);
  }
  // Open-frame perimeter canopy fascia beams (blue/yellow corporate band + under-glow LED trim)
  addBox(g, 5.9, 0.34, 0.24, canopyBlue, -0.95, 2.52, 0.1);
  addBox(g, 5.9, 0.08, 0.26, canopyYellow, -0.95, 2.34, 0.1, 0, false);
  addBox(g, 5.6, 0.05, 0.14, ledStrip, -0.95, 2.28, 0.1, 0, false);
  // Side perimeter canopy beams (leaving center completely open for clear top-down tactical sightlines!)
  addBox(g, 0.22, 0.32, 3.7, canopyBlue, -3.7, 2.52, 1.88);
  addBox(g, 0.22, 0.32, 3.7, canopyBlue, 1.8, 2.52, 1.88);
  addBox(g, 0.24, 0.08, 3.7, canopyYellow, -3.7, 2.34, 1.88, 0, false);
  addBox(g, 0.24, 0.08, 3.7, canopyYellow, 1.8, 2.34, 1.88, 0, false);

  // Main "POSTO HORIZONTE" Fascia Signboard above Convenience Store & Oil Bay North Wall (z = -3.55)
  const postoSignTex = createSignboardTexture(
    'POSTO HORIZONTE 24H',
    'COMBUSTÍVEIS · CONVENIÊNCIA · ÓLEO',
    '#0c4a6e',
    '#facc15',
    '#f8fafc',
  );
  addBox(g, 5.8, 0.84, 0.18, canopyBlue, 0.5, 2.02, -3.56);
  const postoSignFace = new THREE.Mesh(
    new THREE.PlaneGeometry(5.6, 0.74),
    new THREE.MeshBasicMaterial({ map: postoSignTex, toneMapped: false }),
  );
  postoSignFace.position.set(0.5, 2.02, -3.46);
  g.add(postoSignFace);

  // Tall Illuminated Highway Fuel Price Totem Pole at Southwest Forecourt Corner (-5.4, +4.9)
  const totem = new THREE.Group();
  addBox(totem, 0.24, 4.2, 0.24, steelCol, 0, 2.1, 0);
  addBox(totem, 1.55, 2.4, 0.28, canopyBlue, 0, 3.1, 0);
  const priceTex = createSignboardTexture(
    'HORIZONTE',
    'GAS 5.89 · ETA 3.99 · DIE 6.19',
    '#082f49',
    '#4ade80',
    '#facc15',
  );
  const priceFace = new THREE.Mesh(
    new THREE.PlaneGeometry(1.42, 0.9),
    new THREE.MeshBasicMaterial({ map: priceTex, toneMapped: false }),
  );
  priceFace.position.set(0, 3.1, 0.15);
  totem.add(priceFace);
  totem.position.set(-4.6, -0.1, gridH / 2 + 1.0);
  g.add(totem);

  // External Bulk Fuel Tanks & Safety Fence East of Tank Yard
  const eastTanksX = gridW / 2 + 2.5;
  addBox(g, 3.4, 0.1, 5.4, new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 }), eastTanksX, -0.08, 1.2, 0, false);
  for (const tz of [0.0, 2.2]) {
    const extTank = createPropModel('fuel_tank');
    if (extTank) {
      extTank.position.set(eastTanksX, -0.02, tz);
      extTank.scale.setScalar(1.65);
      g.add(extTank);
    }
  }
  // Safety yellow bollards guarding tank yard & air/water service column
  for (const bz of [-1.0, 0.5, 2.0, 3.4]) {
    const bol = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.7, 8), canopyYellow);
    bol.position.set(gridW / 2 + 0.7, 0.24, bz);
    g.add(bol);
  }

  // Parked highway customer cars outside the tactical perimeter
  const carA = createPropModel('parked_car', 0, 0xdc2626);
  if (carA) {
    carA.position.set(-gridW / 2 - 5.2, -0.11, -1.5);
    g.add(carA);
  }
  const carB = createPropModel('parked_car', 1, 0xe2e8f0);
  if (carB) {
    carB.position.set(2.5, -0.11, -gridH / 2 - 2.6);
    carB.rotation.y = Math.PI / 2;
    g.add(carB);
  }

  // Bright forecourt floodlight poles
  const pole1 = createStreetlamp(4.3, true);
  pole1.position.set(-gridW / 2 - 0.8, -0.1, -3.8);
  g.add(pole1);
  const pole2 = createStreetlamp(4.3, true);
  pole2.position.set(gridW / 2 + 1.0, -0.1, gridH / 2 + 1.0);
  g.add(pole2);
}

// ============================================================================
// 6. SÍTIO BOA VISTA — Countryside pasture, red dirt farm road, wooden ranch
//    gate, grazing cows, rustic roofs, elevated rural water tower & groves
// ============================================================================
function buildRuralWorld(
  g: THREE.Group,
  gridW: number,
  gridH: number,
  textures: ProceduralTextureSet,
): void {
  const pastureTex = textures.grassDry.clone();
  pastureTex.repeat.set(12, 12);
  pastureTex.needsUpdate = true;
  const pastureMat = new THREE.MeshStandardMaterial({
    map: pastureTex,
    color: 0xd9d2a8,
    roughness: 0.95,
    metalness: 0.01,
  });
  const dirtTex = textures.dirtRoad.clone();
  dirtTex.repeat.set(2, 14);
  dirtTex.needsUpdate = true;
  const dirtMat = new THREE.MeshStandardMaterial({
    map: dirtTex,
    color: 0xe6ccb2,
    roughness: 0.94,
    metalness: 0.02,
  });
  const woodRail = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.88, metalness: 0.02 });
  const woodPost = new THREE.MeshStandardMaterial({ color: 0x4b2e16, roughness: 0.9, metalness: 0.02 });
  const roofTerracotta = new THREE.MeshStandardMaterial({ color: 0xa13d24, roughness: 0.8, metalness: 0.05 });
  const roofZinc = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.56, metalness: 0.45 });
  const waterTowerBlue = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.42, metalness: 0.22 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.48, metalness: 0.65 });

  // Expansive rural countryside pasture ground fading softly into dusk fog
  const outerGround = new THREE.Mesh(new THREE.PlaneGeometry(92, 92), pastureMat);
  outerGround.rotation.x = -Math.PI / 2;
  outerGround.position.y = -0.14;
  outerGround.receiveShadow = true;
  g.add(outerGround);

  // Red dirt countryside access road along the west approach (under & west of ABT) and curving south
  addBox(g, 5.6, 0.035, 68, dirtMat, -gridW / 2 - 2.3, -0.125, 0, 0, false);
  addBox(g, 48, 0.035, 4.2, dirtMat, 6, -0.125, gridH / 2 + 2.8, 0, false);

  // Subtle earthy base frame beneath tactical grid (no urban asphalt box!)
  addBox(g, gridW + 0.3, 0.08, gridH + 0.3, new THREE.MeshStandardMaterial({ color: 0x4b3b28, roughness: 0.94 }), 0, -0.095, 0, 0, false);

  // Rustic Wooden Ranch Archway & Signboard ("SÍTIO BOA VISTA") at southwest entrance
  const gateZ = gridH / 2 + 0.7;
  addBox(g, 0.22, 2.3, 0.22, woodPost, -3.5, 1.05, gateZ);
  addBox(g, 0.22, 2.3, 0.22, woodPost, -0.9, 1.05, gateZ);
  addBox(g, 3.0, 0.22, 0.22, woodRail, -2.2, 2.15, gateZ);
  const ranchSignTex = createSignboardTexture(
    'SÍTIO BOA VISTA',
    'ESTRADA RURAL · ZONA AGRÍCOLA',
    '#451a03',
    '#eab308',
    '#fef3c7',
  );
  const ranchSignFace = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 0.56),
    new THREE.MeshBasicMaterial({ map: ranchSignTex, toneMapped: false }),
  );
  ranchSignFace.position.set(-2.2, 2.15, gateZ + 0.13);
  g.add(ranchSignFace);

  // Perimeter split-rail wooden pasture fences around North, South & East ranch borders
  for (let fx = -4.2; fx <= 5.2; fx += 1.4) {
    addBox(g, 0.1, 0.72, 0.1, woodPost, fx, 0.24, -gridH / 2 - 0.65);
    addBox(g, 1.42, 0.07, 0.06, woodRail, fx + 0.7, 0.45, -gridH / 2 - 0.65);
    addBox(g, 1.42, 0.07, 0.06, woodRail, fx + 0.7, 0.22, -gridH / 2 - 0.65);
  }
  for (let fx = 0.2; fx <= 5.2; fx += 1.4) {
    addBox(g, 0.1, 0.72, 0.1, woodPost, fx, 0.24, gridH / 2 + 0.65);
    addBox(g, 1.42, 0.07, 0.06, woodRail, fx + 0.7, 0.45, gridH / 2 + 0.65);
    addBox(g, 1.42, 0.07, 0.06, woodRail, fx + 0.7, 0.22, gridH / 2 + 0.65);
  }

  // Cutaway pitched farmhouse terracotta eave along the rear east wall of Casa Rural (x=7..10, y=3..5 => wx=+1.5..+4.5, wz=-1.0..+1.0)
  const houseEave = addBox(g, 0.62, 0.14, 3.2, roofTerracotta, 5.22, 1.38, 0.0);
  houseEave.rotation.z = -0.34;
  // Cutaway corrugated zinc eave along the rear east wall of Galpão Agrícola (x=6..10, y=6..7 => wz=+2.0..+3.0)
  const barnEave = addBox(g, 0.68, 0.12, 2.2, roofZinc, 5.24, 1.42, 2.5);
  barnEave.rotation.z = -0.28;

  // Elevated Rural Water Tower ("Caixa d'Água") right beside East hydrant (x=11, y=5 => wx=+5.5, wz=+1.0)
  const towerX = gridW / 2 + 1.4;
  const towerZ = 1.0;
  for (const [lx, lz] of [[-0.45, -0.45], [0.45, -0.45], [-0.45, 0.45], [0.45, 0.45]]) {
    addBox(g, 0.1, 2.2, 0.1, steelMat, towerX + lx, 1.0, towerZ + lz);
  }
  addBox(g, 1.25, 0.1, 1.25, steelMat, towerX, 2.12, towerZ);
  const tankCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.68, 1.12, 14), waterTowerBlue);
  tankCyl.position.set(towerX, 2.72, towerZ);
  tankCyl.castShadow = true;
  g.add(tankCyl);
  const tankCap = new THREE.Mesh(new THREE.ConeGeometry(0.66, 0.28, 14), waterTowerBlue);
  tankCap.position.set(towerX, 3.42, towerZ);
  g.add(tankCap);

  // Decorative grazing cows safely outside the active wildfire zone (paddock to the north-west & south-east)
  const cowSpots: Array<[number, number, number, number]> = [
    [-2.5, -6.5, 0.8, 0x3b2718],
    [0.2, -7.2, -1.1, 0x1e1b18],
    [8.2, -2.5, 2.4, 0x452c1b],
  ];
  for (const [cx, cz, rot, patch] of cowSpots) {
    const cow = createPropModel('cow', 0, patch);
    if (cow) {
      cow.position.set(cx, -0.13, cz);
      cow.rotation.y = rot;
      cow.scale.setScalar(1.32);
      g.add(cow);
    }
  }

  // Countryside stacked hay bales & wooden farm cart near the barn exterior
  const extHay = createPropModel('hay_bales');
  if (extHay) {
    extHay.position.set(gridW / 2 + 1.8, -0.12, 3.8);
    extHay.scale.setScalar(1.35);
    g.add(extHay);
  }

  // Surrounding countryside tree groves & dry pasture brush framing the horizon
  const groveTrees: Array<[number, number, number]> = [
    [-4.8, -6.4, 1.25],
    [2.4, -7.0, 1.35],
    [6.2, -6.2, 1.2],
    [8.8, -5.2, 1.3],
    [9.4, 0.4, 1.15],
    [8.6, 5.4, 1.25],
    [3.6, 6.8, 1.15],
    [-4.6, 6.2, 1.1],
    [-9.6, -2.8, 1.3],
    [-9.8, 3.4, 1.2],
  ];
  for (const [tx, tz, sc] of groveTrees) {
    const t = createYardTreeModel(sc);
    t.position.set(tx, -0.14, tz);
    g.add(t);
  }

  // Single rustic wooden farmyard light pole near the farmhouse approach
  const farmPole = createStreetlamp(3.6, false);
  farmPole.position.set(-gridW / 2 - 0.6, -0.12, 3.2);
  g.add(farmPole);
}
