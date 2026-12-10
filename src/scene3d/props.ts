import * as THREE from 'three';
import { PropKind, PropPlacement, Tile } from '../game/types';

const materialCache = new Map<string, THREE.MeshStandardMaterial>();

function getMat(
  key: string,
  color: number,
  roughness = 0.78,
  metalness = 0.08,
  extra?: Partial<THREE.MeshStandardMaterialParameters>,
): THREE.MeshStandardMaterial {
  const fullKey = `${key}_${color}_${roughness}_${metalness}_${extra?.emissive ?? 0}_${extra?.opacity ?? 1}`;
  let mat = materialCache.get(fullKey);
  if (!mat) {
    mat = new THREE.MeshStandardMaterial({
      color,
      roughness,
      metalness,
      ...extra,
    });
    materialCache.set(fullKey, mat);
  }
  return mat;
}

function addPart(
  parent: THREE.Group,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  pos: [number, number, number],
  rot?: [number, number, number],
  castShadow = true,
): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(pos[0], pos[1], pos[2]);
  if (rot) mesh.rotation.set(rot[0], rot[1], rot[2]);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

/**
 * Low-poly procedural 3D prop library with recognizable multi-part silhouettes,
 * grounded flush at y = 0. Supports tint/variant customization.
 */
export function createPropModel(
  kind: PropKind,
  variant = 0,
  tintColor?: number,
): THREE.Group | null {
  if (kind === 'truck') return null; // Hero fire truck built separately

  const g = new THREE.Group();

  const woodWarm = getMat('woodWarm', tintColor ?? (variant % 2 === 0 ? 0x7c5338 : 0x5c3d28), 0.78, 0.04);
  const woodDark = getMat('woodDark', 0x452b1b, 0.82, 0.04);
  const fabric = getMat('fabric', tintColor ?? (variant % 2 === 0 ? 0x475569 : 0x6b4f4b), 0.9, 0.02);
  const cream = getMat('cream', 0xe7e5e4, 0.82, 0.02);
  const whiteGloss = getMat('whiteGloss', 0xf1f5f9, 0.34, 0.14);
  const steel = getMat('steel', 0xcbd5e1, 0.28, 0.78);
  const darkMetal = getMat('darkMetal', 0x1e293b, 0.52, 0.48);
  const slateMetal = getMat('slateMetal', 0x475569, 0.45, 0.6);
  const glass = getMat('glass', 0xbae6fd, 0.14, 0.2, { transparent: true, opacity: 0.46 });
  const hazardYellow = getMat('hazardYellow', 0xeab308, 0.34, 0.45);
  const hazardOrange = getMat('hazardOrange', 0xd97706, 0.38, 0.42);
  const safetyRed = getMat('safetyRed', 0xdc2626, 0.34, 0.35);
  const foliageA = getMat('foliageA', 0x226b45, 0.85, 0.02);
  const foliageB = getMat('foliageB', 0x2f855a, 0.82, 0.02);
  const terracotta = getMat('terracotta', 0xb4532a, 0.86, 0.04);
  const carton = getMat('carton', 0xb07d48, 0.88, 0.02);
  const flourCloth = getMat('flourCloth', 0xece3d0, 0.92, 0.01);

  switch (kind) {
    // === RESIDENTIAL PROPS ===
    case 'stove': {
      addPart(g, new THREE.BoxGeometry(0.68, 0.66, 0.62), steel, [0, 0.33, 0]);
      addPart(g, new THREE.BoxGeometry(0.54, 0.34, 0.04), darkMetal, [0, 0.28, 0.31], undefined, false);
      addPart(g, new THREE.BoxGeometry(0.46, 0.035, 0.04), steel, [0, 0.42, 0.34], undefined, false);
      addPart(g, new THREE.BoxGeometry(0.68, 0.16, 0.08), steel, [0, 0.72, -0.27]);
      for (const [bx, bz] of [[-0.17, -0.14], [0.17, -0.14], [-0.17, 0.14], [0.17, 0.14]]) {
        addPart(g, new THREE.CylinderGeometry(0.08, 0.09, 0.03, 10), darkMetal, [bx, 0.675, bz], undefined, false);
      }
      break;
    }

    case 'fridge': {
      addPart(g, new THREE.BoxGeometry(0.46, 0.96, 0.46), whiteGloss, [0, 0.48, 0]);
      addPart(g, new THREE.BoxGeometry(0.47, 0.02, 0.02), darkMetal, [0, 0.64, 0.23], undefined, false);
      addPart(g, new THREE.BoxGeometry(0.03, 0.2, 0.04), steel, [0.17, 0.78, 0.25], undefined, false);
      addPart(g, new THREE.BoxGeometry(0.03, 0.28, 0.04), steel, [0.17, 0.42, 0.25], undefined, false);
      break;
    }

    case 'kitchen_cabinet': {
      addPart(g, new THREE.BoxGeometry(0.74, 0.56, 0.4), woodWarm, [0, 0.28, 0]);
      addPart(g, new THREE.BoxGeometry(0.78, 0.05, 0.44), cream, [0, 0.585, 0]);
      addPart(g, new THREE.BoxGeometry(0.02, 0.44, 0.02), darkMetal, [0, 0.28, 0.205], undefined, false);
      addPart(g, new THREE.BoxGeometry(0.06, 0.02, 0.03), steel, [-0.12, 0.42, 0.215], undefined, false);
      addPart(g, new THREE.BoxGeometry(0.06, 0.02, 0.03), steel, [0.12, 0.42, 0.215], undefined, false);
      break;
    }

    case 'sofa': {
      addPart(g, new THREE.BoxGeometry(0.44, 0.2, 0.84), fabric, [-0.16, 0.14, 0]);
      addPart(g, new THREE.BoxGeometry(0.14, 0.44, 0.84), fabric, [-0.34, 0.3, 0]);
      addPart(g, new THREE.BoxGeometry(0.46, 0.3, 0.1), fabric, [-0.16, 0.23, -0.39]);
      addPart(g, new THREE.BoxGeometry(0.46, 0.3, 0.1), fabric, [-0.16, 0.23, 0.39]);
      // Seat cushions + warm throw pillow
      addPart(g, new THREE.BoxGeometry(0.34, 0.07, 0.34), getMat('sofaCush', 0x64748b, 0.9), [-0.12, 0.26, -0.18]);
      addPart(g, new THREE.BoxGeometry(0.34, 0.07, 0.34), getMat('sofaCush', 0x64748b, 0.9), [-0.12, 0.26, 0.18]);
      addPart(g, new THREE.BoxGeometry(0.12, 0.16, 0.16), terracotta, [-0.22, 0.36, -0.24], [0, 0.2, 0.25]);
      break;
    }

    case 'table': {
      addPart(g, new THREE.BoxGeometry(0.68, 0.055, 0.56), woodWarm, [0, 0.43, 0]);
      for (const [lx, lz] of [[-0.28, -0.22], [0.28, -0.22], [-0.28, 0.22], [0.28, 0.22]]) {
        addPart(g, new THREE.BoxGeometry(0.055, 0.42, 0.055), woodDark, [lx, 0.21, lz]);
      }
      break;
    }

    case 'chair': {
      addPart(g, new THREE.BoxGeometry(0.26, 0.04, 0.26), woodWarm, [0, 0.26, 0]);
      addPart(g, new THREE.BoxGeometry(0.26, 0.28, 0.04), woodWarm, [0, 0.42, -0.11]);
      for (const [lx, lz] of [[-0.1, -0.1], [0.1, -0.1], [-0.1, 0.1], [0.1, 0.1]]) {
        addPart(g, new THREE.BoxGeometry(0.035, 0.26, 0.035), woodDark, [lx, 0.13, lz]);
      }
      break;
    }

    case 'tv': {
      addPart(g, new THREE.BoxGeometry(0.76, 0.25, 0.24), woodDark, [0, 0.125, -0.28]);
      addPart(g, new THREE.BoxGeometry(0.64, 0.36, 0.04), darkMetal, [0, 0.46, -0.3]);
      addPart(g, new THREE.BoxGeometry(0.58, 0.3, 0.045), getMat('tvScreen', 0x0f172a, 0.15, 0.4), [0, 0.46, -0.295], undefined, false);
      addPart(g, new THREE.BoxGeometry(0.14, 0.08, 0.1), steel, [0, 0.28, -0.3]);
      break;
    }

    case 'bookshelf': {
      addPart(g, new THREE.BoxGeometry(0.56, 0.88, 0.24), woodDark, [0, 0.44, 0]);
      const bookColors = [0x991b1b, 0x1d4ed8, 0x15803d, 0xd97706, 0x7e22ce];
      for (let row = 0; row < 3; row++) {
        const y = 0.2 + row * 0.25;
        addPart(g, new THREE.BoxGeometry(0.5, 0.03, 0.22), woodWarm, [0, y - 0.09, 0.01]);
        for (let b = 0; b < 4; b++) {
          const bMat = getMat(`book_${(row + b) % bookColors.length}`, bookColors[(row + b) % bookColors.length], 0.85);
          addPart(g, new THREE.BoxGeometry(0.08, 0.14 + ((row + b) % 2) * 0.03, 0.14), bMat, [-0.16 + b * 0.11, y, 0.03], undefined, false);
        }
      }
      break;
    }

    case 'wardrobe': {
      addPart(g, new THREE.BoxGeometry(0.68, 0.98, 0.38), woodWarm, [0, 0.49, 0]);
      addPart(g, new THREE.BoxGeometry(0.02, 0.88, 0.02), woodDark, [0, 0.49, 0.195], undefined, false);
      addPart(g, new THREE.BoxGeometry(0.03, 0.12, 0.03), steel, [-0.07, 0.54, 0.205], undefined, false);
      addPart(g, new THREE.BoxGeometry(0.03, 0.12, 0.03), steel, [0.07, 0.54, 0.205], undefined, false);
      break;
    }

    case 'nightstand': {
      addPart(g, new THREE.BoxGeometry(0.28, 0.34, 0.26), woodWarm, [0, 0.17, 0]);
      addPart(g, new THREE.CylinderGeometry(0.03, 0.04, 0.1, 8), steel, [0, 0.39, 0], undefined, false);
      addPart(g, new THREE.CylinderGeometry(0.06, 0.1, 0.12, 10), cream, [0, 0.48, 0], undefined, false);
      break;
    }

    case 'bed_double': {
      addPart(g, new THREE.BoxGeometry(0.84, 0.18, 0.82), woodDark, [0, 0.11, 0]);
      addPart(g, new THREE.BoxGeometry(0.78, 0.15, 0.76), cream, [0, 0.26, 0]);
      addPart(g, new THREE.BoxGeometry(0.79, 0.08, 0.46), getMat('bedDuvet', 0x3b6078, 0.9), [0, 0.3, 0.15]);
      addPart(g, new THREE.BoxGeometry(0.84, 0.48, 0.08), woodDark, [0, 0.26, -0.4]);
      addPart(g, new THREE.BoxGeometry(0.3, 0.08, 0.18), whiteGloss, [-0.2, 0.38, -0.24]);
      addPart(g, new THREE.BoxGeometry(0.3, 0.08, 0.18), whiteGloss, [0.2, 0.38, -0.24]);
      break;
    }

    case 'bed_single': {
      addPart(g, new THREE.BoxGeometry(0.58, 0.18, 0.82), woodWarm, [0.06, 0.11, 0]);
      addPart(g, new THREE.BoxGeometry(0.52, 0.14, 0.76), getMat('kidBed', 0x2563eb, 0.88), [0.06, 0.25, 0]);
      addPart(g, new THREE.BoxGeometry(0.58, 0.44, 0.07), woodWarm, [0.06, 0.24, -0.4]);
      addPart(g, new THREE.BoxGeometry(0.36, 0.08, 0.18), cream, [0.06, 0.35, -0.24]);
      break;
    }

    case 'sink': {
      addPart(g, new THREE.BoxGeometry(0.52, 0.5, 0.4), woodWarm, [0, 0.25, -0.22]);
      addPart(g, new THREE.CylinderGeometry(0.18, 0.14, 0.1, 12), whiteGloss, [0, 0.54, -0.2]);
      addPart(g, new THREE.BoxGeometry(0.05, 0.14, 0.08), steel, [0, 0.62, -0.34]);
      break;
    }

    case 'potted_plant': {
      addPart(g, new THREE.CylinderGeometry(0.12, 0.09, 0.18, 10), terracotta, [0, 0.09, 0]);
      addPart(g, new THREE.DodecahedronGeometry(0.14, 0), foliageA, [0, 0.27, 0]);
      addPart(g, new THREE.DodecahedronGeometry(0.1, 0), foliageB, [0.07, 0.36, 0.04]);
      addPart(g, new THREE.DodecahedronGeometry(0.09, 0), foliageA, [-0.07, 0.33, -0.05]);
      break;
    }

    case 'mailbox': {
      addPart(g, new THREE.CylinderGeometry(0.03, 0.035, 0.62, 8), darkMetal, [0, 0.31, 0]);
      addPart(g, new THREE.BoxGeometry(0.18, 0.15, 0.26), getMat('mailboxBlue', 0x1d4ed8, 0.42, 0.4), [0, 0.66, 0]);
      addPart(g, new THREE.BoxGeometry(0.02, 0.1, 0.05), safetyRed, [0.1, 0.72, -0.04], undefined, false);
      break;
    }

    case 'trash_bin': {
      addPart(g, new THREE.BoxGeometry(0.24, 0.42, 0.24), getMat('binGreen', 0x166534, 0.62, 0.1), [0, 0.21, 0]);
      addPart(g, new THREE.BoxGeometry(0.26, 0.05, 0.26), darkMetal, [0, 0.44, 0]);
      break;
    }

    case 'parked_car': {
      const carPaint = getMat('sedanPaint', tintColor ?? 0x3b82f6, 0.3, 0.45);
      addPart(g, new THREE.BoxGeometry(1.12, 0.36, 2.05), carPaint, [0, 0.32, 0]);
      addPart(g, new THREE.BoxGeometry(0.96, 0.3, 1.05), carPaint, [0, 0.62, 0.08]);
      addPart(g, new THREE.BoxGeometry(0.98, 0.22, 0.92), getMat('carGlass', 0x0f172a, 0.1, 0.8), [0, 0.62, 0.08]);
      for (const [wx, wz] of [[-0.56, -0.62], [0.56, -0.62], [-0.56, 0.62], [0.56, 0.62]]) {
        addPart(g, new THREE.CylinderGeometry(0.16, 0.16, 0.12, 12), darkMetal, [wx, 0.16, wz], [0, 0, Math.PI / 2]);
      }
      break;
    }

    // === BAKERY & COMMERCIAL PROPS ===
    case 'bakery_oven': {
      // Heavy stainless industrial multi-deck bakery oven with glowing baking windows
      const ovenGlow = getMat('ovenGlow', 0xfb923c, 0.3, 0.1, { emissive: 0xea580c, emissiveIntensity: 0.7 });
      addPart(g, new THREE.BoxGeometry(0.84, 0.94, 0.72), slateMetal, [0, 0.47, 0]);
      addPart(g, new THREE.BoxGeometry(0.86, 0.1, 0.76), steel, [0, 0.96, 0]);
      addPart(g, new THREE.BoxGeometry(0.62, 0.18, 0.04), ovenGlow, [0, 0.68, 0.365], undefined, false);
      addPart(g, new THREE.BoxGeometry(0.62, 0.18, 0.04), ovenGlow, [0, 0.36, 0.365], undefined, false);
      addPart(g, new THREE.CylinderGeometry(0.08, 0.09, 0.28, 10), darkMetal, [-0.22, 1.1, -0.18]);
      break;
    }

    case 'bakery_fridge': {
      // Commercial glass-door beverage/pastry refrigerator
      const innerLit = getMat('fridgeLit', 0xe0f2fe, 0.2, 0.1, { emissive: 0x38bdf8, emissiveIntensity: 0.28 });
      addPart(g, new THREE.BoxGeometry(0.64, 0.98, 0.44), whiteGloss, [0, 0.49, 0]);
      addPart(g, new THREE.BoxGeometry(0.52, 0.72, 0.04), innerLit, [0, 0.52, 0.22], undefined, false);
      addPart(g, new THREE.BoxGeometry(0.54, 0.74, 0.02), glass, [0, 0.52, 0.235], undefined, false);
      addPart(g, new THREE.BoxGeometry(0.64, 0.12, 0.45), safetyRed, [0, 0.94, 0.01]);
      break;
    }

    case 'counter': {
      const breadMat = getMat('breadWarm', 0xd97706, 0.78);
      addPart(g, new THREE.BoxGeometry(0.84, 0.44, 0.52), woodWarm, [0, 0.22, 0]);
      addPart(g, new THREE.BoxGeometry(0.86, 0.04, 0.56), cream, [0, 0.46, 0]);
      addPart(g, new THREE.BoxGeometry(0.82, 0.28, 0.48), glass, [0, 0.62, 0], undefined, false);
      addPart(g, new THREE.BoxGeometry(0.24, 0.08, 0.22), breadMat, [-0.22, 0.52, 0], undefined, false);
      addPart(g, new THREE.BoxGeometry(0.24, 0.08, 0.22), breadMat, [0.22, 0.52, 0], undefined, false);
      break;
    }

    case 'display_case': {
      addPart(g, new THREE.BoxGeometry(0.76, 0.36, 0.46), woodDark, [0, 0.18, 0]);
      addPart(g, new THREE.BoxGeometry(0.72, 0.38, 0.42), glass, [0, 0.55, 0], undefined, false);
      addPart(g, new THREE.BoxGeometry(0.62, 0.03, 0.34), steel, [0, 0.52, 0], undefined, false);
      addPart(g, new THREE.BoxGeometry(0.16, 0.1, 0.16), terracotta, [-0.18, 0.59, 0], undefined, false);
      addPart(g, new THREE.BoxGeometry(0.16, 0.1, 0.16), hazardYellow, [0.16, 0.59, 0], undefined, false);
      break;
    }

    case 'cafe_table': {
      addPart(g, new THREE.CylinderGeometry(0.26, 0.26, 0.04, 14), cream, [0, 0.42, 0]);
      addPart(g, new THREE.CylinderGeometry(0.035, 0.045, 0.4, 8), darkMetal, [0, 0.2, 0]);
      addPart(g, new THREE.CylinderGeometry(0.16, 0.18, 0.03, 12), darkMetal, [0, 0.015, 0]);
      break;
    }

    case 'cash_register': {
      addPart(g, new THREE.BoxGeometry(0.22, 0.08, 0.2), darkMetal, [0, 0.04, 0]);
      addPart(g, new THREE.BoxGeometry(0.18, 0.12, 0.12), slateMetal, [0, 0.12, -0.02], [-0.25, 0, 0]);
      addPart(g, new THREE.BoxGeometry(0.12, 0.05, 0.02), getMat('regDisp', 0x38bdf8, 0.2, 0.1, { emissive: 0x0284c7, emissiveIntensity: 0.6 }), [0, 0.2, -0.04], undefined, false);
      break;
    }

    case 'flour_sacks': {
      addPart(g, new THREE.CapsuleGeometry(0.12, 0.16, 4, 8), flourCloth, [-0.1, 0.12, 0], [0, 0.2, Math.PI / 2]);
      addPart(g, new THREE.CapsuleGeometry(0.11, 0.16, 4, 8), flourCloth, [0.1, 0.11, 0.06], [0, -0.4, Math.PI / 2]);
      addPart(g, new THREE.CapsuleGeometry(0.11, 0.14, 4, 8), flourCloth, [0, 0.26, 0.02], [0.15, 0.6, Math.PI / 2]);
      break;
    }

    case 'crate_stack': {
      addPart(g, new THREE.BoxGeometry(0.32, 0.24, 0.32), carton, [-0.08, 0.12, 0]);
      addPart(g, new THREE.BoxGeometry(0.26, 0.2, 0.26), woodWarm, [0.12, 0.1, 0.12]);
      addPart(g, new THREE.BoxGeometry(0.24, 0.2, 0.24), carton, [-0.04, 0.34, 0.02], [0, 0.25, 0]);
      break;
    }

    case 'shelf': {
      for (const [sx, sz] of [[-0.36, -0.2], [0.36, -0.2], [-0.36, 0.2], [0.36, 0.2]]) {
        addPart(g, new THREE.BoxGeometry(0.045, 0.92, 0.045), darkMetal, [sx, 0.46, sz]);
      }
      addPart(g, new THREE.BoxGeometry(0.76, 0.04, 0.44), steel, [0, 0.32, 0]);
      addPart(g, new THREE.BoxGeometry(0.76, 0.04, 0.44), steel, [0, 0.68, 0]);
      addPart(g, new THREE.BoxGeometry(0.26, 0.22, 0.26), carton, [-0.18, 0.45, 0]);
      addPart(g, new THREE.BoxGeometry(0.22, 0.2, 0.24), carton, [0.18, 0.8, 0]);
      break;
    }

    case 'desk': {
      addPart(g, new THREE.BoxGeometry(0.76, 0.055, 0.44), woodWarm, [0, 0.44, 0]);
      addPart(g, new THREE.BoxGeometry(0.12, 0.44, 0.4), woodDark, [-0.3, 0.22, 0]);
      addPart(g, new THREE.BoxGeometry(0.12, 0.44, 0.4), woodDark, [0.3, 0.22, 0]);
      addPart(g, new THREE.BoxGeometry(0.3, 0.22, 0.035), darkMetal, [0, 0.59, -0.1]);
      addPart(g, new THREE.BoxGeometry(0.26, 0.17, 0.04), getMat('monLit', 0x0ea5e9, 0.2, 0.2, { emissive: 0x0369a1, emissiveIntensity: 0.45 }), [0, 0.59, -0.095], undefined, false);
      break;
    }

    // === INDUSTRIAL & INTERACTIVE HAZARD PROPS ===
    case 'barrel': {
      addPart(g, new THREE.CylinderGeometry(0.24, 0.24, 0.64, 12), hazardOrange, [0, 0.32, 0]);
      addPart(g, new THREE.CylinderGeometry(0.255, 0.255, 0.1, 12), hazardYellow, [0, 0.46, 0]);
      addPart(g, new THREE.CylinderGeometry(0.255, 0.255, 0.06, 12), darkMetal, [0, 0.14, 0]);
      addPart(g, new THREE.CylinderGeometry(0.05, 0.05, 0.07, 8), steel, [0.08, 0.66, 0]);
      break;
    }

    case 'chemical_tank': {
      addPart(g, new THREE.CylinderGeometry(0.32, 0.32, 0.78, 14), hazardYellow, [0, 0.42, 0]);
      addPart(g, new THREE.CylinderGeometry(0.335, 0.335, 0.12, 14), darkMetal, [0, 0.48, 0]);
      addPart(g, new THREE.SphereGeometry(0.31, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), hazardYellow, [0, 0.8, 0]);
      addPart(g, new THREE.CylinderGeometry(0.06, 0.06, 0.18, 8), safetyRed, [0, 1.05, 0]);
      break;
    }

    case 'car_wreck': {
      const carBody = getMat('wreckBody', 0x475569, 0.44, 0.52);
      addPart(g, new THREE.BoxGeometry(0.86, 0.32, 0.56), carBody, [0, 0.26, 0]);
      addPart(g, new THREE.BoxGeometry(0.46, 0.24, 0.48), carBody, [-0.04, 0.52, 0]);
      for (const [wx, wz] of [[-0.26, 0.28], [0.26, 0.28], [-0.26, -0.28], [0.26, -0.28]]) {
        addPart(g, new THREE.CylinderGeometry(0.12, 0.12, 0.08, 10), darkMetal, [wx, 0.12, wz], [Math.PI / 2, 0, 0], false);
      }
      break;
    }

    case 'electrical_box': {
      const boltMat = new THREE.MeshBasicMaterial({ color: 0xfacc15, toneMapped: false });
      addPart(g, new THREE.BoxGeometry(0.36, 0.78, 0.26), slateMetal, [0, 0.39, 0]);
      addPart(g, new THREE.BoxGeometry(0.2, 0.22, 0.04), boltMat, [0, 0.52, 0.135], undefined, false);
      addPart(g, new THREE.BoxGeometry(0.18, 0.06, 0.06), darkMetal, [0, 0.28, 0.14], undefined, false);
      break;
    }

    case 'gas_pipe': {
      addPart(g, new THREE.CylinderGeometry(0.08, 0.08, 0.76, 10), hazardYellow, [-0.14, 0.38, 0]);
      addPart(g, new THREE.CylinderGeometry(0.08, 0.08, 0.56, 10), hazardYellow, [0.14, 0.28, 0]);
      addPart(g, new THREE.BoxGeometry(0.36, 0.1, 0.1), hazardYellow, [0, 0.58, 0]);
      addPart(g, new THREE.TorusGeometry(0.14, 0.032, 8, 14), safetyRed, [0, 0.74, 0.08]);
      break;
    }

    case 'forklift': {
      // Compact low-poly warehouse forklift (amber body, roll cage, vertical mast & steel forks)
      const liftYellow = getMat('liftYellow', 0xf59e0b, 0.38, 0.35);
      addPart(g, new THREE.BoxGeometry(0.46, 0.28, 0.56), liftYellow, [0, 0.22, -0.08]);
      addPart(g, new THREE.BoxGeometry(0.46, 0.16, 0.18), darkMetal, [0, 0.28, -0.34]); // Counterweight
      // Overhead roll cage posts & roof
      for (const [cx, cz] of [[-0.2, -0.26], [0.2, -0.26], [-0.2, 0.12], [0.2, 0.12]]) {
        addPart(g, new THREE.BoxGeometry(0.04, 0.48, 0.04), darkMetal, [cx, 0.6, cz]);
      }
      addPart(g, new THREE.BoxGeometry(0.44, 0.04, 0.42), darkMetal, [0, 0.85, -0.07]);
      // Front hydraulic mast & twin forks
      addPart(g, new THREE.BoxGeometry(0.06, 0.88, 0.06), darkMetal, [-0.14, 0.48, 0.22]);
      addPart(g, new THREE.BoxGeometry(0.06, 0.88, 0.06), darkMetal, [0.14, 0.48, 0.22]);
      addPart(g, new THREE.BoxGeometry(0.06, 0.03, 0.38), steel, [-0.12, 0.08, 0.42]);
      addPart(g, new THREE.BoxGeometry(0.06, 0.03, 0.38), steel, [0.12, 0.08, 0.42]);
      for (const [wx, wz] of [[-0.25, -0.24], [0.25, -0.24], [-0.25, 0.14], [0.25, 0.14]]) {
        addPart(g, new THREE.CylinderGeometry(0.1, 0.1, 0.08, 10), darkMetal, [wx, 0.1, wz], [0, 0, Math.PI / 2]);
      }
      break;
    }

    case 'pallet_crates': {
      addPart(g, new THREE.BoxGeometry(0.64, 0.07, 0.56), woodWarm, [0, 0.035, 0]);
      addPart(g, new THREE.BoxGeometry(0.28, 0.26, 0.26), carton, [-0.14, 0.2, -0.1]);
      addPart(g, new THREE.BoxGeometry(0.26, 0.22, 0.24), carton, [0.15, 0.18, 0.08]);
      addPart(g, new THREE.BoxGeometry(0.26, 0.22, 0.24), getMat('blueCrate', 0x1d4ed8, 0.65), [-0.04, 0.42, -0.06], [0, 0.18, 0]);
      break;
    }

    case 'industrial_rack': {
      // Heavy blue/orange steel warehouse pallet rack
      const rackBlue = getMat('rackBlue', 0x1d4ed8, 0.42, 0.6);
      for (const [sx, sz] of [[-0.38, -0.2], [0.38, -0.2], [-0.38, 0.2], [0.38, 0.2]]) {
        addPart(g, new THREE.BoxGeometry(0.05, 1.06, 0.05), rackBlue, [sx, 0.53, sz]);
      }
      addPart(g, new THREE.BoxGeometry(0.82, 0.05, 0.44), hazardOrange, [0, 0.38, 0]);
      addPart(g, new THREE.BoxGeometry(0.82, 0.05, 0.44), hazardOrange, [0, 0.78, 0]);
      addPart(g, new THREE.BoxGeometry(0.3, 0.24, 0.28), carton, [-0.18, 0.52, 0]);
      addPart(g, new THREE.CylinderGeometry(0.12, 0.12, 0.28, 10), getMat('drumBlue', 0x0284c7, 0.4, 0.5), [0.2, 0.54, 0]);
      addPart(g, new THREE.BoxGeometry(0.32, 0.22, 0.28), carton, [0.14, 0.91, 0]);
      break;
    }

    case 'drum_cluster': {
      const drumBlue = getMat('drumBlue', 0x0284c7, 0.38, 0.5);
      const drumGreen = getMat('drumGreen', 0x15803d, 0.4, 0.48);
      addPart(g, new THREE.CylinderGeometry(0.14, 0.14, 0.44, 10), drumBlue, [-0.14, 0.22, -0.08]);
      addPart(g, new THREE.CylinderGeometry(0.14, 0.14, 0.44, 10), drumGreen, [0.14, 0.22, -0.04]);
      addPart(g, new THREE.CylinderGeometry(0.14, 0.14, 0.44, 10), hazardOrange, [0, 0.22, 0.16]);
      break;
    }

    case 'gas_cylinder_rack': {
      // Steel cage with 3 tall pressurized industrial cylinders
      const cylTeal = getMat('cylTeal', 0x0f766e, 0.32, 0.58);
      addPart(g, new THREE.BoxGeometry(0.56, 0.05, 0.28), darkMetal, [0, 0.025, 0]);
      addPart(g, new THREE.BoxGeometry(0.56, 0.04, 0.28), hazardYellow, [0, 0.46, 0]);
      for (const cx of [-0.17, 0, 0.17]) {
        addPart(g, new THREE.CylinderGeometry(0.065, 0.065, 0.64, 10), cx === 0 ? safetyRed : cylTeal, [cx, 0.35, 0]);
        addPart(g, new THREE.SphereGeometry(0.063, 8, 6), steel, [cx, 0.68, 0]);
      }
      break;
    }

    case 'pipe_manifold': {
      addPart(g, new THREE.CylinderGeometry(0.055, 0.055, 0.84, 8), steel, [-0.12, 0.42, 0]);
      addPart(g, new THREE.CylinderGeometry(0.055, 0.055, 0.84, 8), hazardYellow, [0.12, 0.42, 0]);
      addPart(g, new THREE.CylinderGeometry(0.05, 0.05, 0.36, 8), steel, [0, 0.68, 0], [0, 0, Math.PI / 2]);
      addPart(g, new THREE.TorusGeometry(0.08, 0.02, 6, 12), safetyRed, [0, 0.68, 0.08]);
      break;
    }

    case 'transformer': {
      // High-voltage substation transformer with radiator fins and ceramic bushings
      addPart(g, new THREE.BoxGeometry(0.64, 0.72, 0.48), slateMetal, [0, 0.36, 0]);
      for (const fx of [-0.24, -0.08, 0.08, 0.24]) {
        addPart(g, new THREE.BoxGeometry(0.04, 0.54, 0.56), darkMetal, [fx, 0.36, 0]);
      }
      for (const bx of [-0.18, 0, 0.18]) {
        addPart(g, new THREE.CylinderGeometry(0.04, 0.055, 0.24, 8), terracotta, [bx, 0.84, 0]);
        addPart(g, new THREE.SphereGeometry(0.045, 8, 6), steel, [bx, 0.97, 0]);
      }
      break;
    }

    case 'hazard_barrier': {
      addPart(g, new THREE.BoxGeometry(0.76, 0.14, 0.08), hazardYellow, [0, 0.46, 0]);
      addPart(g, new THREE.BoxGeometry(0.18, 0.145, 0.085), darkMetal, [-0.2, 0.46, 0]);
      addPart(g, new THREE.BoxGeometry(0.18, 0.145, 0.085), darkMetal, [0.2, 0.46, 0]);
      addPart(g, new THREE.BoxGeometry(0.06, 0.52, 0.06), darkMetal, [-0.32, 0.26, 0]);
      addPart(g, new THREE.BoxGeometry(0.06, 0.52, 0.06), darkMetal, [0.32, 0.26, 0]);
      break;
    }

    // === APARTMENT / CONDOMINIUM PROPS ===
    case 'intercom_desk': {
      // Condo reception / concierge desk with intercom monitor and key board
      addPart(g, new THREE.BoxGeometry(0.78, 0.54, 0.42), woodDark, [0, 0.27, 0]);
      addPart(g, new THREE.BoxGeometry(0.82, 0.05, 0.46), cream, [0, 0.565, 0]);
      addPart(g, new THREE.BoxGeometry(0.78, 0.18, 0.06), woodWarm, [0, 0.68, 0.19]);
      addPart(g, new THREE.BoxGeometry(0.24, 0.18, 0.04), darkMetal, [-0.12, 0.68, -0.06]);
      addPart(
        g,
        new THREE.BoxGeometry(0.2, 0.13, 0.045),
        getMat('intercomScreen', 0x38bdf8, 0.2, 0.2, { emissive: 0x0284c7, emissiveIntensity: 0.55 }),
        [-0.12, 0.68, -0.055],
        undefined,
        false,
      );
      addPart(g, new THREE.BoxGeometry(0.16, 0.06, 0.12), slateMetal, [0.2, 0.61, -0.02], undefined, false);
      break;
    }

    case 'washer_dryer': {
      // Front-loading condo laundry machine with glass drum porthole & control dial
      addPart(g, new THREE.BoxGeometry(0.48, 0.64, 0.46), whiteGloss, [0, 0.32, 0]);
      addPart(g, new THREE.CylinderGeometry(0.15, 0.15, 0.05, 14), slateMetal, [0, 0.3, 0.23], [Math.PI / 2, 0, 0]);
      addPart(g, new THREE.CylinderGeometry(0.11, 0.11, 0.06, 14), darkMetal, [0, 0.3, 0.235], [Math.PI / 2, 0, 0], false);
      addPart(g, new THREE.BoxGeometry(0.42, 0.1, 0.025), slateMetal, [0, 0.56, 0.235], undefined, false);
      addPart(g, new THREE.CylinderGeometry(0.025, 0.025, 0.03, 8), safetyRed, [0.14, 0.56, 0.25], [Math.PI / 2, 0, 0], false);
      break;
    }

    // === GAS STATION / FORECOURT PROPS ===
    case 'fuel_pump': {
      // Classic illuminated gas station dispenser island with price display, canopy arch & hose nozzle
      const pumpBlue = getMat('pumpBlue', 0x0369a1, 0.36, 0.42);
      const displayLit = getMat('pumpDisp', 0x4ade80, 0.2, 0.1, { emissive: 0x22c55e, emissiveIntensity: 0.65 });
      // Concrete island curb
      addPart(g, new THREE.BoxGeometry(0.76, 0.1, 0.5), slateMetal, [0, 0.05, 0]);
      // Main dispenser body
      addPart(g, new THREE.BoxGeometry(0.44, 0.86, 0.3), whiteGloss, [0, 0.52, 0]);
      addPart(g, new THREE.BoxGeometry(0.46, 0.16, 0.32), safetyRed, [0, 0.94, 0]);
      addPart(g, new THREE.BoxGeometry(0.46, 0.22, 0.32), pumpBlue, [0, 0.24, 0]);
      // Digital price/liter readout both sides
      addPart(g, new THREE.BoxGeometry(0.32, 0.16, 0.32), displayLit, [0, 0.66, 0], undefined, false);
      // Rubber hose loop & metal nozzle on side
      addPart(g, new THREE.TorusGeometry(0.14, 0.024, 6, 12, Math.PI * 1.25), darkMetal, [0.24, 0.56, 0], [0, 0, -0.4], false);
      addPart(g, new THREE.BoxGeometry(0.06, 0.14, 0.06), hazardYellow, [0.26, 0.68, 0.04], undefined, false);
      break;
    }

    case 'fuel_tank': {
      // Horizontal pressurized cylindrical fuel storage tank on steel cradles with hazard markings
      addPart(g, new THREE.BoxGeometry(0.12, 0.22, 0.54), darkMetal, [-0.24, 0.11, 0]);
      addPart(g, new THREE.BoxGeometry(0.12, 0.22, 0.54), darkMetal, [0.24, 0.11, 0]);
      addPart(g, new THREE.CylinderGeometry(0.28, 0.28, 0.78, 16), whiteGloss, [0, 0.44, 0], [0, 0, Math.PI / 2]);
      addPart(g, new THREE.SphereGeometry(0.275, 12, 10), whiteGloss, [-0.38, 0.44, 0]);
      addPart(g, new THREE.SphereGeometry(0.275, 12, 10), whiteGloss, [0.38, 0.44, 0]);
      addPart(g, new THREE.CylinderGeometry(0.292, 0.292, 0.12, 16), safetyRed, [0, 0.44, 0], [0, 0, Math.PI / 2]);
      addPart(g, new THREE.CylinderGeometry(0.292, 0.292, 0.08, 16), hazardYellow, [0.2, 0.44, 0], [0, 0, Math.PI / 2]);
      addPart(g, new THREE.CylinderGeometry(0.05, 0.05, 0.16, 8), darkMetal, [-0.14, 0.76, 0]);
      break;
    }

    case 'oil_drum_rack': {
      // Metal spill-containment pallet holding horizontal & upright lubricant oil drums
      const oilBlue = getMat('oilBlue', 0x1d4ed8, 0.36, 0.52);
      const oilAmber = getMat('oilAmber', 0xd97706, 0.38, 0.46);
      addPart(g, new THREE.BoxGeometry(0.76, 0.09, 0.54), hazardYellow, [0, 0.045, 0]);
      addPart(g, new THREE.CylinderGeometry(0.16, 0.16, 0.54, 12), oilBlue, [-0.2, 0.35, -0.06]);
      addPart(g, new THREE.CylinderGeometry(0.16, 0.16, 0.54, 12), oilAmber, [0.18, 0.35, -0.06]);
      addPart(g, new THREE.CylinderGeometry(0.12, 0.12, 0.36, 10), safetyRed, [0, 0.26, 0.18]);
      addPart(g, new THREE.BoxGeometry(0.74, 0.04, 0.04), darkMetal, [0, 0.62, -0.22]);
      break;
    }

    case 'car_lift': {
      // Twin-post automotive hydraulic service lift with steel swing arms
      const liftRed = getMat('liftRed', 0xb91c1c, 0.38, 0.55);
      addPart(g, new THREE.BoxGeometry(0.12, 1.12, 0.14), liftRed, [-0.36, 0.56, 0]);
      addPart(g, new THREE.BoxGeometry(0.12, 1.12, 0.14), liftRed, [0.36, 0.56, 0]);
      addPart(g, new THREE.BoxGeometry(0.84, 0.06, 0.1), darkMetal, [0, 1.1, 0]);
      // Base plates & swing arms
      addPart(g, new THREE.BoxGeometry(0.22, 0.04, 0.28), darkMetal, [-0.36, 0.02, 0]);
      addPart(g, new THREE.BoxGeometry(0.22, 0.04, 0.28), darkMetal, [0.36, 0.02, 0]);
      addPart(g, new THREE.BoxGeometry(0.24, 0.05, 0.44), steel, [-0.22, 0.26, 0], [0, 0.18, 0]);
      addPart(g, new THREE.BoxGeometry(0.24, 0.05, 0.44), steel, [0.22, 0.26, 0], [0, -0.18, 0]);
      break;
    }

    // === RURAL / FARM / WILDFIRE PROPS ===
    case 'tractor': {
      // Classic green/yellow farm tractor with oversized rear tires, hood, exhaust stack & cab rollbar
      const tractorGreen = getMat('tractorGreen', 0x15803d, 0.42, 0.38);
      const wheelRim = getMat('tractorRim', 0xeab308, 0.4, 0.35);
      // Chassis & engine hood
      addPart(g, new THREE.BoxGeometry(0.42, 0.28, 0.72), tractorGreen, [0, 0.34, 0.06]);
      addPart(g, new THREE.BoxGeometry(0.32, 0.26, 0.34), tractorGreen, [0, 0.5, 0.22]);
      // Open driver cab / roof canopy
      addPart(g, new THREE.BoxGeometry(0.4, 0.05, 0.36), tractorGreen, [0, 0.92, -0.14]);
      for (const [px, pz] of [[-0.18, -0.3], [0.18, -0.3], [-0.18, 0.02], [0.18, 0.02]]) {
        addPart(g, new THREE.BoxGeometry(0.035, 0.46, 0.035), darkMetal, [px, 0.68, pz]);
      }
      // Vertical exhaust stack
      addPart(g, new THREE.CylinderGeometry(0.025, 0.03, 0.42, 8), darkMetal, [0.14, 0.76, 0.3]);
      // Big rear tractor tires + hubs
      for (const rx of [-0.28, 0.28]) {
        addPart(g, new THREE.CylinderGeometry(0.22, 0.22, 0.14, 12), darkMetal, [rx, 0.22, -0.18], [0, 0, Math.PI / 2]);
        addPart(g, new THREE.CylinderGeometry(0.11, 0.11, 0.15, 10), wheelRim, [rx, 0.22, -0.18], [0, 0, Math.PI / 2], false);
      }
      // Smaller front tires
      for (const fx of [-0.24, 0.24]) {
        addPart(g, new THREE.CylinderGeometry(0.13, 0.13, 0.1, 10), darkMetal, [fx, 0.13, 0.3], [0, 0, Math.PI / 2]);
      }
      break;
    }

    case 'hay_bales': {
      // Stacked golden straw/hay bales with twine bands
      const straw = getMat('strawGold', 0xc9a24b, 0.94, 0.01);
      const strawLight = getMat('strawLight', 0xdab962, 0.94, 0.01);
      const twine = getMat('twineDark', 0x6b4b2a, 0.9, 0.02);
      addPart(g, new THREE.BoxGeometry(0.42, 0.24, 0.28), straw, [-0.14, 0.12, 0.06]);
      addPart(g, new THREE.BoxGeometry(0.42, 0.24, 0.28), strawLight, [0.16, 0.12, -0.14], [0, 0.18, 0]);
      addPart(g, new THREE.BoxGeometry(0.4, 0.22, 0.26), strawLight, [-0.02, 0.34, -0.02], [0, -0.22, 0]);
      addPart(g, new THREE.BoxGeometry(0.03, 0.25, 0.29), twine, [-0.14, 0.12, 0.06], undefined, false);
      addPart(g, new THREE.BoxGeometry(0.03, 0.23, 0.27), twine, [-0.02, 0.34, -0.02], [0, -0.22, 0], false);
      break;
    }

    case 'cow': {
      // Charming low-poly dairy/pasture cow (decorative only — never blocks movement!)
      const hideWhite = getMat('cowWhite', 0xf3f1ec, 0.88, 0.02);
      const hidePatch = getMat('cowPatch', tintColor ?? 0x2c2520, 0.9, 0.02);
      const snoutPink = getMat('cowSnout', 0xe2a7a2, 0.84, 0.02);
      // Barrel torso + spotted patches
      addPart(g, new THREE.BoxGeometry(0.32, 0.28, 0.56), hideWhite, [0, 0.38, 0]);
      addPart(g, new THREE.BoxGeometry(0.335, 0.16, 0.2), hidePatch, [0, 0.42, -0.08], undefined, false);
      addPart(g, new THREE.BoxGeometry(0.335, 0.14, 0.16), hidePatch, [0, 0.34, 0.15], undefined, false);
      // Head, muzzle & little horns
      addPart(g, new THREE.BoxGeometry(0.2, 0.2, 0.22), hideWhite, [0, 0.48, 0.36], [0.22, 0, 0]);
      addPart(g, new THREE.BoxGeometry(0.18, 0.1, 0.1), snoutPink, [0, 0.42, 0.47], undefined, false);
      addPart(g, new THREE.BoxGeometry(0.04, 0.08, 0.04), cream, [-0.08, 0.6, 0.32], [0, 0, 0.3], false);
      addPart(g, new THREE.BoxGeometry(0.04, 0.08, 0.04), cream, [0.08, 0.6, 0.32], [0, 0, -0.3], false);
      // 4 legs grounded at y=0
      for (const [lx, lz] of [[-0.1, -0.2], [0.1, -0.2], [-0.1, 0.2], [0.1, 0.2]]) {
        addPart(g, new THREE.BoxGeometry(0.065, 0.26, 0.065), hideWhite, [lx, 0.13, lz]);
      }
      break;
    }

    case 'bush_cluster': {
      // Dry scrub / countryside vegetation tuft (low height so flames & firefighters read clearly)
      const dryOlive = getMat('dryOlive', variant % 2 === 0 ? 0x5c6b2d : 0x7c6f2e, 0.92, 0.01);
      const dryGold = getMat('dryGold', 0x9a8238, 0.94, 0.01);
      addPart(g, new THREE.DodecahedronGeometry(0.18, 0), dryOlive, [-0.08, 0.14, 0.04]);
      addPart(g, new THREE.DodecahedronGeometry(0.14, 0), dryGold, [0.12, 0.12, -0.06]);
      addPart(g, new THREE.DodecahedronGeometry(0.12, 0), dryOlive, [0.02, 0.1, 0.14]);
      break;
    }

    case 'water_cistern': {
      // Blue polyethylene rural water tank / cistern with galvanized outlet valve & stand
      const tankBlue = getMat('cisternBlue', 0x0284c7, 0.44, 0.16);
      const tankDark = getMat('cisternDark', 0x0369a1, 0.5, 0.18);
      addPart(g, new THREE.BoxGeometry(0.68, 0.14, 0.68), slateMetal, [0, 0.07, 0]);
      addPart(g, new THREE.CylinderGeometry(0.32, 0.36, 0.58, 14), tankBlue, [0, 0.43, 0]);
      addPart(g, new THREE.CylinderGeometry(0.28, 0.32, 0.08, 14), tankDark, [0, 0.75, 0]);
      addPart(g, new THREE.CylinderGeometry(0.05, 0.05, 0.22, 8), steel, [0.34, 0.24, 0], [0, 0, Math.PI / 2]);
      addPart(g, new THREE.TorusGeometry(0.06, 0.018, 6, 10), safetyRed, [0.42, 0.28, 0]);
      break;
    }

    case 'rural_fence': {
      // Rustic split-rail farm wooden fence segment
      addPart(g, new THREE.CylinderGeometry(0.04, 0.045, 0.54, 7), woodDark, [-0.36, 0.27, 0]);
      addPart(g, new THREE.CylinderGeometry(0.04, 0.045, 0.54, 7), woodDark, [0.36, 0.27, 0]);
      addPart(g, new THREE.BoxGeometry(0.84, 0.055, 0.045), woodWarm, [0, 0.42, 0]);
      addPart(g, new THREE.BoxGeometry(0.84, 0.055, 0.045), woodWarm, [0, 0.22, 0]);
      break;
    }
  }

  return g;
}

/**
 * Composes primary tile prop (if any, excluding truck) AND multiple independent
 * decorative props from `tile.decorProps` into a single tile-local THREE.Group.
 * Decorative props NEVER affect pathfinding or logical collision.
 */
export function buildTilePropComposition(tile: Tile): THREE.Group | null {
  const hasPrimary = Boolean(tile.prop && tile.prop !== 'truck');
  const decorList: PropPlacement[] = tile.decorProps ?? [];
  if (!hasPrimary && decorList.length === 0) return null;

  const container = new THREE.Group();

  if (hasPrimary && tile.prop) {
    const primary = createPropModel(tile.prop);
    if (primary) {
      container.add(primary);
    }
  }

  for (const item of decorList) {
    const model = createPropModel(item.kind, item.variant ?? 0, item.tintColor);
    if (!model) continue;
    model.position.set(item.offsetX ?? 0, item.offsetY ?? 0, item.offsetZ ?? 0);
    if (item.rotY) model.rotation.y = item.rotY;
    if (item.scale && item.scale !== 1) model.scale.setScalar(item.scale);
    container.add(model);
  }

  return container.children.length > 0 ? container : null;
}
