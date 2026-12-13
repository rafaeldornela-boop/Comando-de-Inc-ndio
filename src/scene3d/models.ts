import * as THREE from 'three';
import { Firefighter, PointOfInterest, Tile } from '../game/types';
import { createPropModel } from './props';
import { createLabelSprite } from './textures';
import { ArticulatedVictimVisual, createArticulatedVictimModel } from './victims';

/**
 * Helper: creates a mesh with shadow flags and adds it to parent.
 */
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
 * Composite 10-part procedural 3D Firefighter (bottom-center grounded at y = 0).
 * Varies roughness/metalness across bunker gear, reflective stripes, metallic EPR tank, and glossy helmet.
 */
export function createFirefighterModel(
  ff: Firefighter,
  contactShadowTex: THREE.Texture,
): {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  carriedVictimMount: THREE.Group;
  selectionRing: THREE.Mesh;
  carryIndicator: THREE.Mesh;
  badge: THREE.Sprite;
} {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);
  const carriedVictimMount = new THREE.Group();
  carriedVictimMount.position.set(0, 0.84, -0.05);
  bodyGroup.add(carriedVictimMount);

  // Soft radial contact shadow flush on floor
  const shadowMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.92, 0.92),
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    }),
  );
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.018;
  root.add(shadowMesh);

  // Selection ring on floor
  const selectionRing = new THREE.Mesh(
    new THREE.RingGeometry(0.38, 0.48, 28),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(ff.accentColor),
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  selectionRing.rotation.x = -Math.PI / 2;
  selectionRing.position.y = 0.032;
  selectionRing.visible = false;
  root.add(selectionRing);

  // Materials with real roughness contrast
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x16191f, roughness: 0.85, metalness: 0.1 });
  const gearMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.78, metalness: 0.08 });
  const stripeMat = new THREE.MeshStandardMaterial({
    color: 0xd9f99d,
    emissive: 0x65a30d,
    emissiveIntensity: 0.25,
    roughness: 0.32,
    metalness: 0.25,
  });
  const helmetMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(ff.accentColor),
    roughness: 0.22,
    metalness: 0.25,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.12,
    metalness: 0.75,
  });
  const tankMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    roughness: 0.28,
    metalness: 0.55,
  });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd6a581, roughness: 0.72, metalness: 0.04 });

  // 1-2. Articulated Legs (hip pivots at y = 0.34)
  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.11, 0.34, 0);
  bodyGroup.add(leftLegPivot);
  addPart(leftLegPivot, new THREE.CylinderGeometry(0.085, 0.095, 0.34, 10), bootMat, [0, -0.17, 0]);

  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.11, 0.34, 0);
  bodyGroup.add(rightLegPivot);
  addPart(rightLegPivot, new THREE.CylinderGeometry(0.085, 0.095, 0.34, 10), bootMat, [0, -0.17, 0]);

  // 3. Turnout Coat Torso
  addPart(bodyGroup, new THREE.CylinderGeometry(0.2, 0.23, 0.44, 12), gearMat, [0, 0.54, 0]);

  // 4. Reflective High-Vis Chest Band
  addPart(bodyGroup, new THREE.CylinderGeometry(0.215, 0.225, 0.08, 12), stripeMat, [0, 0.46, 0]);

  // 5-6. Articulated Arms (shoulder pivots at y = 0.68)
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.25, 0.68, 0.02);
  bodyGroup.add(leftArmPivot);
  addPart(leftArmPivot, new THREE.CapsuleGeometry(0.065, 0.22, 4, 8), gearMat, [0, -0.14, 0.02], [0.22, 0, 0.14]);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.25, 0.68, 0.02);
  bodyGroup.add(rightArmPivot);
  addPart(rightArmPivot, new THREE.CapsuleGeometry(0.065, 0.22, 4, 8), gearMat, [0, -0.14, 0.05], [-0.36, 0, -0.12]);

  // 7. EPR / SCBA Oxygen Cylinder on Back
  addPart(bodyGroup, new THREE.CapsuleGeometry(0.085, 0.24, 6, 10), tankMat, [0, 0.58, -0.22]);

  // 8. Head + Neck
  addPart(bodyGroup, new THREE.SphereGeometry(0.145, 14, 12), skinMat, [0, 0.88, 0]);

  // 9. Sculpted Firefighter Helmet Dome + Wide Rear Brim
  addPart(bodyGroup, new THREE.SphereGeometry(0.175, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), helmetMat, [0, 0.91, -0.01]);
  addPart(bodyGroup, new THREE.CylinderGeometry(0.2, 0.22, 0.035, 14), helmetMat, [0, 0.89, -0.04], [-0.14, 0, 0]);

  // 10. Front Visor / Face Shield
  addPart(bodyGroup, new THREE.BoxGeometry(0.2, 0.08, 0.08), visorMat, [0, 0.88, 0.13]);

  // 11. Specialty Hand Tool Silhouette (parented inside rightArmPivot so it swings/raises naturally!)
  const toolMetal = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.26, metalness: 0.8 });
  const toolRed = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.32, metalness: 0.35 });
  if (ff.specialty === 'firefighting') {
    // Pressurized Hose Nozzle
    addPart(rightArmPivot, new THREE.CylinderGeometry(0.04, 0.055, 0.34, 10), toolMetal, [0.01, -0.2, 0.22], [Math.PI / 2, 0, 0]);
  } else if (ff.specialty === 'breaching') {
    // Fire Axe
    addPart(rightArmPivot, new THREE.CylinderGeometry(0.022, 0.022, 0.56, 8), new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.8 }), [0.03, -0.12, 0.2], [0.4, 0, 0]);
    addPart(rightArmPivot, new THREE.BoxGeometry(0.04, 0.16, 0.14), toolMetal, [0.03, 0.1, 0.3]);
  } else if (ff.specialty === 'search_rescue') {
    // Thermal Camera
    addPart(rightArmPivot, new THREE.BoxGeometry(0.12, 0.12, 0.16), new THREE.MeshStandardMaterial({ color: 0x06b6d4, roughness: 0.3, metalness: 0.4 }), [0.01, -0.16, 0.22]);
  } else if (ff.specialty === 'hazmat') {
    // Multigas Detector & Hazmat chemical canister
    addPart(rightArmPivot, new THREE.BoxGeometry(0.11, 0.14, 0.08), new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.32, metalness: 0.35 }), [0.01, -0.16, 0.2]);
    addPart(rightArmPivot, new THREE.CylinderGeometry(0.014, 0.014, 0.14, 6), toolMetal, [0.01, -0.06, 0.2]);
  } else {
    // Medkit / APH bag
    addPart(rightArmPivot, new THREE.BoxGeometry(0.18, 0.14, 0.1), toolRed, [0.03, -0.23, 0.18]);
  }

  // Carrying indicator halo above shoulder
  const carryIndicator = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.12, 0),
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.55,
      roughness: 0.3,
    }),
  );
  carryIndicator.position.set(0, 1.32, 0);
  carryIndicator.visible = false;
  root.add(carryIndicator);

  // Floating tactical callsign badge (e.g. "1 MARCOS")
  const firstName = ff.name.split(' ')[1]?.toUpperCase() ?? String(ff.number);
  const badge = createLabelSprite(`${ff.number} · ${firstName}`, {
    bg: 'rgba(13, 18, 26, 0.9)',
    border: ff.accentColor,
    color: '#F8FAFC',
    fontSize: 34,
    width: 220,
    height: 54,
    scaleX: 0.96,
    scaleY: 0.24,
  });
  badge.position.set(0, 1.62, 0);
  badge.renderOrder = 25;
  (badge.material as THREE.SpriteMaterial).depthTest = false;
  root.add(badge);

  return {
    root,
    bodyGroup,
    leftLegPivot,
    rightLegPivot,
    leftArmPivot,
    rightArmPivot,
    carriedVictimMount,
    selectionRing,
    carryIndicator,
    badge,
  };
}

/**
 * Composite 12-part procedural 3D ABT-04 Fire Engine grounded in Safe Zone.
 */
export function createFireTruckModel(contactShadowTex: THREE.Texture): {
  group: THREE.Group;
  beaconRed: THREE.Mesh;
  beaconBlue: THREE.Mesh;
} {
  const group = new THREE.Group();

  // Ground shadow
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.4, 2.55),
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.018;
  group.add(shadow);

  const redBody = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.28, metalness: 0.35 });
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.65, metalness: 0.45 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.16, metalness: 0.88 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.1, metalness: 0.8 });
  const whiteStripe = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35, metalness: 0.1 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x111317, roughness: 0.9, metalness: 0.05 });

  // 1. Chassis frame
  addPart(group, new THREE.BoxGeometry(0.84, 0.18, 2.18), darkMetal, [0, 0.22, 0]);
  // 2. Main equipment box (rear)
  addPart(group, new THREE.BoxGeometry(0.86, 0.66, 1.38), redBody, [0, 0.62, 0.34]);
  // 3. Forward cab
  addPart(group, new THREE.BoxGeometry(0.84, 0.62, 0.72), redBody, [0, 0.6, -0.74]);
  // 4. Reflective white side stripe
  addPart(group, new THREE.BoxGeometry(0.88, 0.09, 2.1), whiteStripe, [0, 0.54, -0.02]);
  // 5. Tinted windshield
  addPart(group, new THREE.BoxGeometry(0.76, 0.26, 0.06), glassMat, [0, 0.72, -1.09]);
  // 6. Chrome front bumper & grille
  addPart(group, new THREE.BoxGeometry(0.88, 0.14, 0.12), chromeMat, [0, 0.25, -1.12]);
  addPart(group, new THREE.BoxGeometry(0.54, 0.18, 0.05), chromeMat, [0, 0.44, -1.11]);
  // 7. Side aluminum roll-up equipment doors
  addPart(group, new THREE.BoxGeometry(0.88, 0.34, 0.96), chromeMat, [0, 0.62, 0.36]);
  // 8. Rooftop aluminum extension ladder
  addPart(group, new THREE.BoxGeometry(0.28, 0.08, 1.48), chromeMat, [-0.18, 0.99, 0.34]);
  // 9. Headlights
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfef08a,
    emissiveIntensity: 0.9,
    roughness: 0.2,
  });
  addPart(group, new THREE.BoxGeometry(0.14, 0.08, 0.04), headlightMat, [-0.32, 0.42, -1.11], undefined, false);
  addPart(group, new THREE.BoxGeometry(0.14, 0.08, 0.04), headlightMat, [0.32, 0.42, -1.11], undefined, false);

  // 10. Four wheels + hubcaps
  const wheelGeo = new THREE.CylinderGeometry(0.17, 0.17, 0.12, 14);
  const hubGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.13, 10);
  for (const [wx, wz] of [[-0.42, -0.68], [0.42, -0.68], [-0.42, 0.62], [0.42, 0.62]]) {
    addPart(group, wheelGeo, tireMat, [wx, 0.17, wz], [0, 0, Math.PI / 2]);
    addPart(group, hubGeo, chromeMat, [wx, 0.17, wz], [0, 0, Math.PI / 2], false);
  }

  // 11-12. Alternating emergency strobe beacons on cab roof
  const beaconRed = addPart(
    group,
    new THREE.BoxGeometry(0.24, 0.09, 0.14),
    new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xef4444,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    }),
    [-0.18, 0.96, -0.78],
    undefined,
    false,
  );
  const beaconBlue = addPart(
    group,
    new THREE.BoxGeometry(0.24, 0.09, 0.14),
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    }),
    [0.18, 0.96, -0.78],
    undefined,
    false,
  );

  return { group, beaconRed, beaconBlue };
}

/**
 * Delegates to the expanded procedural prop library.
 */
export function createFurniturePropModel(prop: NonNullable<Tile['prop']>): THREE.Group | null {
  return createPropModel(prop);
}

/**
 * Composite 3D Victim / POI group (switches smoothly between ? beacon, thermal signature,
 * and articulated low-poly human victim with pose & condition indicators).
 */
export function createPoi3DModel(poi?: PointOfInterest): {
  root: THREE.Group;
  unknownBeacon: THREE.Group;
  thermalBeacon: THREE.Group;
  victimGroup: THREE.Group;
  articulatedVictim: ArticulatedVictimVisual;
  statusRing: THREE.Mesh;
} {
  const root = new THREE.Group();

  // Unknown suspect "?" beacon
  const unknownBeacon = new THREE.Group();
  const qSprite = createLabelSprite('?', {
    bg: 'rgba(120, 53, 15, 0.92)',
    border: '#FBBF24',
    color: '#FEF3C7',
    fontSize: 44,
    width: 72,
    height: 72,
    scaleX: 0.48,
    scaleY: 0.48,
  });
  qSprite.position.set(0, 0.72, 0);
  unknownBeacon.add(qSprite);
  const qRing = new THREE.Mesh(
    new THREE.RingGeometry(0.22, 0.3, 20),
    new THREE.MeshBasicMaterial({ color: 0xfbbf24, side: THREE.DoubleSide, transparent: true, opacity: 0.75, depthWrite: false }),
  );
  qRing.rotation.x = -Math.PI / 2;
  qRing.position.y = 0.04;
  unknownBeacon.add(qRing);
  root.add(unknownBeacon);

  // Thermal camera life-signature hologram
  const thermalBeacon = new THREE.Group();
  const tCore = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.2, 0),
    new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xf97316,
      emissiveIntensity: 1.0,
      roughness: 0.2,
    }),
  );
  tCore.position.y = 0.55;
  thermalBeacon.add(tCore);
  const tLabel = createLabelSprite('VIDA', {
    bg: 'rgba(8, 51, 68, 0.92)',
    border: '#22D3EE',
    color: '#ECFEFF',
    fontSize: 32,
    width: 140,
    height: 52,
    scaleX: 0.7,
    scaleY: 0.26,
  });
  tLabel.position.set(0, 1.05, 0);
  thermalBeacon.add(tLabel);
  thermalBeacon.visible = false;
  root.add(thermalBeacon);

  // Revealed articulated civilian victim (adult male / adult female / child + 6 poses)
  const victimGroup = new THREE.Group();
  const articulatedVictim = createArticulatedVictimModel(poi?.victimProfile);
  victimGroup.add(articulatedVictim.group);

  const shortName = poi?.name ? poi.name.split('(')[0].trim().toUpperCase() : 'VÍTIMA';
  const vBadge = createLabelSprite(shortName, {
    bg: 'rgba(120, 53, 15, 0.92)',
    border: '#FBBF24',
    color: '#FEF3C7',
    fontSize: 26,
    width: 210,
    height: 46,
    scaleX: 0.92,
    scaleY: 0.22,
  });
  vBadge.position.set(0, 1.02, 0);
  victimGroup.add(vBadge);
  victimGroup.visible = false;
  root.add(victimGroup);

  const statusRing = new THREE.Mesh(
    new THREE.RingGeometry(0.3, 0.39, 24),
    new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide, transparent: true, opacity: 0.85, depthWrite: false }),
  );
  statusRing.rotation.x = -Math.PI / 2;
  statusRing.position.y = 0.04;
  statusRing.visible = false;
  root.add(statusRing);

  return { root, unknownBeacon, thermalBeacon, victimGroup, articulatedVictim, statusRing };
}

/**
 * Composite 3D Rubble cluster blocking a tile.
 */
export function createRubbleModel(): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x64605b, roughness: 0.92, metalness: 0.05 });
  const beamMat = new THREE.MeshStandardMaterial({ color: 0x452b1d, roughness: 0.88, metalness: 0.04 });
  addPart(g, new THREE.DodecahedronGeometry(0.22, 0), stoneMat, [-0.18, 0.16, -0.1]);
  addPart(g, new THREE.DodecahedronGeometry(0.19, 0), stoneMat, [0.18, 0.14, 0.12]);
  addPart(g, new THREE.DodecahedronGeometry(0.15, 0), stoneMat, [0.02, 0.11, -0.22]);
  addPart(g, new THREE.BoxGeometry(0.62, 0.09, 0.12), beamMat, [0, 0.24, 0.04], [0.18, 0.45, -0.25]);
  return g;
}

/**
 * Composite 3D Backyard Tree for natural outdoor perimeter framing (never boxed void).
 */
export function createYardTreeModel(scale = 1): THREE.Group {
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4a3525, roughness: 0.9, metalness: 0.02 });
  const foliageA = new THREE.MeshStandardMaterial({ color: 0x1e3a2f, roughness: 0.85, metalness: 0.04 });
  const foliageB = new THREE.MeshStandardMaterial({ color: 0x264b3b, roughness: 0.8, metalness: 0.04 });

  addPart(g, new THREE.CylinderGeometry(0.09, 0.14, 0.95, 8), trunkMat, [0, 0.47, 0]);
  addPart(g, new THREE.DodecahedronGeometry(0.52, 1), foliageA, [0, 1.25, 0]);
  addPart(g, new THREE.DodecahedronGeometry(0.38, 1), foliageB, [0.24, 1.5, 0.14]);
  addPart(g, new THREE.DodecahedronGeometry(0.35, 1), foliageA, [-0.22, 1.44, -0.12]);
  g.scale.setScalar(scale);
  return g;
}
