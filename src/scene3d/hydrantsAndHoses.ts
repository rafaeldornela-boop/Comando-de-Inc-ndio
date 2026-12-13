import * as THREE from 'three';
import { GridPos, HoseLineState, HydrantState } from '../game/types';

export interface Hydrant3DVisual {
  id: string;
  root: THREE.Group;
  statusRing: THREE.Mesh;
  supplyRing: THREE.Mesh;
  beaconCap: THREE.Mesh;
}

/**
 * Recognizable low-poly 3D fire hydrant (municipal red or industrial yellow pillar)
 * with flanged base, dual brass Storz side couplings, bonnet dome, and status halo.
 */
export function createHydrant3DModel(
  hydrant: HydrantState,
  shadowTexture: THREE.Texture,
): Hydrant3DVisual {
  const root = new THREE.Group();
  root.name = `hydrant_${hydrant.id}`;

  const isIndustrial = hydrant.id.includes('dep');
  const bodyColor = isIndustrial ? 0xeab308 : 0xdc2626;
  const accentColor = isIndustrial ? 0xb45309 : 0x991b1b;

  const bodyMat = new THREE.MeshStandardMaterial({
    color: bodyColor,
    roughness: 0.36,
    metalness: 0.38,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.5,
    metalness: 0.65,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    roughness: 0.28,
    metalness: 0.82,
  });
  const stripeMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.45,
    metalness: 0.15,
  });

  // Ground contact shadow
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.68, 0.68),
    new THREE.MeshBasicMaterial({
      map: shadowTexture,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.012;
  root.add(shadow);

  // Offset slightly toward sidewalk corner so a firefighter standing on the tile never clips into the hydrant
  const pillar = new THREE.Group();
  pillar.position.set(-0.22, 0, -0.22);
  root.add(pillar);

  // Cast-iron base flange
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.175, 0.08, 10), darkMetalMat);
  base.position.y = 0.04;
  base.castShadow = true;
  base.receiveShadow = true;
  pillar.add(base);

  // Main column barrel
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.118, 0.44, 12), bodyMat);
  barrel.position.y = 0.29;
  barrel.castShadow = true;
  barrel.receiveShadow = true;
  pillar.add(barrel);

  // Reflective white band around barrel
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.112, 0.065, 12), stripeMat);
  band.position.y = 0.22;
  pillar.add(band);

  // Upper collar flange
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.132, 0.125, 0.055, 12), new THREE.MeshStandardMaterial({
    color: accentColor,
    roughness: 0.4,
    metalness: 0.4,
  }));
  collar.position.y = 0.51;
  collar.castShadow = true;
  pillar.add(collar);

  // Domed bonnet
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), bodyMat);
  dome.position.y = 0.53;
  dome.castShadow = true;
  pillar.add(dome);

  // Top pentagonal valve nut (emissive indicator when pressurized)
  const beaconCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.038, 0.045, 0.06, 5),
    new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.0,
      roughness: 0.3,
      metalness: 0.7,
    }),
  );
  beaconCap.position.y = 0.65;
  pillar.add(beaconCap);

  // Two lateral 2.5" Storz brass outlets + one front steamer outlet
  const nozzleGeo = new THREE.CylinderGeometry(0.044, 0.044, 0.12, 8);
  nozzleGeo.rotateZ(Math.PI / 2);
  const leftNozzle = new THREE.Mesh(nozzleGeo, brassMat);
  leftNozzle.position.set(-0.12, 0.38, 0);
  pillar.add(leftNozzle);

  const rightNozzle = new THREE.Mesh(nozzleGeo, brassMat);
  rightNozzle.position.set(0.12, 0.38, 0);
  pillar.add(rightNozzle);

  const frontNozzleGeo = new THREE.CylinderGeometry(0.054, 0.054, 0.11, 8);
  frontNozzleGeo.rotateX(Math.PI / 2);
  const frontNozzle = new THREE.Mesh(frontNozzleGeo, brassMat);
  frontNozzle.position.set(0, 0.37, 0.11);
  pillar.add(frontNozzle);

  // Ground tactical ring showing available vs connected hydrant status
  const statusRing = new THREE.Mesh(
    new THREE.RingGeometry(0.24, 0.32, 24),
    new THREE.MeshBasicMaterial({
      color: 0x94a3b8,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  statusRing.rotation.x = -Math.PI / 2;
  statusRing.position.set(-0.22, 0.024, -0.22);
  root.add(statusRing);

  // Secondary pulsing ring when actively supplying the ABT truck
  const supplyRing = new THREE.Mesh(
    new THREE.RingGeometry(0.35, 0.41, 24),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      toneMapped: false,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  supplyRing.rotation.x = -Math.PI / 2;
  supplyRing.position.set(-0.22, 0.026, -0.22);
  supplyRing.visible = false;
  root.add(supplyRing);

  const visual: Hydrant3DVisual = {
    id: hydrant.id,
    root,
    statusRing,
    supplyRing,
    beaconCap,
  };
  updateHydrant3DVisual(visual, hydrant);
  return visual;
}

export function updateHydrant3DVisual(visual: Hydrant3DVisual, hydrant: HydrantState): void {
  const ringMat = visual.statusRing.material as THREE.MeshBasicMaterial;
  const capMat = visual.beaconCap.material as THREE.MeshStandardMaterial;

  if (!hydrant.operational) {
    ringMat.color.setHex(0xef4444);
    ringMat.opacity = 0.45;
    capMat.emissive.setHex(0xef4444);
    capMat.emissiveIntensity = 0.2;
    visual.supplyRing.visible = false;
  } else if (hydrant.connected) {
    ringMat.color.setHex(hydrant.supplyingTruck ? 0x38bdf8 : 0x22c55e);
    ringMat.opacity = 0.88;
    capMat.emissive.setHex(0x38bdf8);
    capMat.emissiveIntensity = 1.6;
    visual.supplyRing.visible = hydrant.supplyingTruck;
  } else {
    ringMat.color.setHex(0x94a3b8);
    ringMat.opacity = 0.48;
    capMat.emissive.setHex(0x0ea5e9);
    capMat.emissiveIntensity = 0.0;
    visual.supplyRing.visible = false;
  }
}

/**
 * Builds a physical 3D fire hose laying cleanly along the floor through `line.path`
 * with curved bends, Storz brass couplings, and distinct visual feedback per line state.
 */
export function buildHoseLine3DGroup(
  line: HoseLineState,
  gridToWorldX: (gx: number) => number,
  gridToWorldZ: (gy: number) => number,
  laneOffsetIndex = 0,
  getElevationY?: (gx: number, gy: number) => number,
): THREE.Group {
  const group = new THREE.Group();
  group.name = `hose_${line.id}`;
  if (line.path.length === 0) return group;

  // Slight deterministic lateral offset so 2 overlapping hoses don't z-fight
  const laneOffset = (laneOffsetIndex % 3 - 1) * 0.095;
  const isFlat = line.status === 'no_water' || line.status === 'disconnected' || line.status === 'damaged';
  const yBase = isFlat ? 0.042 : 0.068;
  const radius = isFlat ? 0.034 : 0.052;

  let hoseColor = 0xf59e0b; // ABT attack line: high-vis fire yellow-amber
  let emissiveColor = 0x78350f;
  let emissiveIntensity = 0.28;

  if (line.status === 'connected' && line.sourceKind === 'hydrant') {
    hoseColor = 0x38bdf8; // Pressurized hydrant attack line: vivid sky-cyan
    emissiveColor = 0x0369a1;
    emissiveIntensity = 0.36;
  } else if (line.status === 'no_water') {
    hoseColor = 0x64748b; // Depressurized / empty reservoir: flat desaturated slate
    emissiveColor = 0x0f172a;
    emissiveIntensity = 0.05;
  } else if (line.status === 'disconnected') {
    hoseColor = 0xf97316; // Disconnected: warning orange
    emissiveColor = 0x9a3412;
    emissiveIntensity = 0.35;
  } else if (line.status === 'damaged') {
    hoseColor = 0xdc2626; // Damaged: charred crimson
    emissiveColor = 0x7f1d1d;
    emissiveIntensity = 0.45;
  }

  const pts: THREE.Vector3[] = line.path.map((p, idx) => {
    let wx = gridToWorldX(p.x);
    let wz = gridToWorldZ(p.y);
    const elev = getElevationY ? getElevationY(p.x, p.y) : 0;
    if (idx === 0) {
      if (line.sourceKind === 'hydrant') {
        // Connect straight into the hydrant pillar corner
        wx -= 0.22;
        wz -= 0.22;
      } else {
        // Connect to the right-side pump manifold of the ABT fire truck
        wx += 0.24;
      }
    } else if (idx < line.path.length - 1) {
      wx += laneOffset;
      wz += laneOffset * 0.6;
    } else {
      // End neatly at the firefighter's nozzle foot position
      wx += laneOffset * 0.5;
    }
    return new THREE.Vector3(wx, yBase + elev, wz);
  });

  // Handle 1-tile hose (firefighter standing on same tile as hydrant/truck)
  if (pts.length === 1) {
    pts.push(new THREE.Vector3(pts[0].x + 0.26, pts[0].y, pts[0].z + 0.22));
  }

  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.35);
  const tubularSegments = Math.max(12, line.path.length * 8);
  const tubeGeo = new THREE.TubeGeometry(curve, tubularSegments, radius, 7, false);
  const tubeMat = new THREE.MeshStandardMaterial({
    color: hoseColor,
    emissive: emissiveColor,
    emissiveIntensity,
    roughness: isFlat ? 0.82 : 0.46,
    metalness: 0.14,
  });
  const tubeMesh = new THREE.Mesh(tubeGeo, tubeMat);
  tubeMesh.castShadow = false;
  tubeMesh.receiveShadow = true;
  if (isFlat) {
    tubeMesh.scale.y = 0.55; // Visually flattened when depressurized
  }
  group.add(tubeMesh);

  // Brass Storz couplings at source, every 2 cells, and firefighter nozzle end
  const couplingMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    roughness: 0.3,
    metalness: 0.85,
  });
  const couplingGeo = new THREE.CylinderGeometry(radius * 1.45, radius * 1.45, 0.085, 8);
  couplingGeo.rotateX(Math.PI / 2);

  for (let i = 0; i < pts.length; i++) {
    const shouldPlace = i === 0 || i === pts.length - 1 || i % 2 === 0;
    if (!shouldPlace) continue;
    const c = new THREE.Mesh(couplingGeo, couplingMat);
    c.position.copy(pts[i]);
    const lookTarget = i < pts.length - 1 ? pts[i + 1] : pts[i - 1];
    c.lookAt(lookTarget);
    group.add(c);
  }

  // Alert ring on the terminal end when hose is dry, disconnected, or damaged
  if (line.status !== 'connected') {
    const endPt = pts[pts.length - 1];
    const alertColor =
      line.status === 'damaged' ? 0xef4444 : line.status === 'disconnected' ? 0xf97316 : 0x94a3b8;
    const alertRing = new THREE.Mesh(
      new THREE.RingGeometry(0.18, 0.27, 20),
      new THREE.MeshBasicMaterial({
        color: alertColor,
        toneMapped: false,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    alertRing.rotation.x = -Math.PI / 2;
    alertRing.position.set(endPt.x, 0.045, endPt.z);
    group.add(alertRing);
  }

  return group;
}

/**
 * Thick blue supply hose ("linha adutora") connecting a pressurized hydrant directly to the ABT truck.
 */
export function buildTruckSupplyLine3DGroup(
  path: GridPos[],
  gridToWorldX: (gx: number) => number,
  gridToWorldZ: (gy: number) => number,
): THREE.Group {
  const group = new THREE.Group();
  if (path.length < 2) return group;

  const pts = path.map((p, idx) => {
    let wx = gridToWorldX(p.x);
    let wz = gridToWorldZ(p.y);
    if (idx === 0) {
      wx -= 0.22;
      wz -= 0.22;
    } else if (idx === path.length - 1) {
      wx += 0.26;
    } else {
      wx -= 0.14;
      wz += 0.14;
    }
    return new THREE.Vector3(wx, 0.052, wz);
  });

  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.35);
  const geo = new THREE.TubeGeometry(curve, Math.max(12, path.length * 7), 0.064, 8, false);
  const mat = new THREE.MeshStandardMaterial({
    color: 0x0284c7,
    emissive: 0x0369a1,
    emissiveIntensity: 0.42,
    roughness: 0.4,
    metalness: 0.2,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  group.add(mesh);

  return group;
}

/**
 * Cleanly disposes geometries & materials of a dynamically rebuilt hose group.
 */
export function disposeObject3DTree(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry?.dispose();
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => m.dispose());
      } else {
        obj.material?.dispose();
      }
    }
  });
}
