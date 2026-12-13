import * as THREE from 'three';
import { GridPos } from '../game/types';

export const SECOND_FLOOR_Y = 2.05;

export interface SecondFloorBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export interface SecondFloorRenderParts {
  root: THREE.Group;
  slabGroup: THREE.Group;
  pillarsGroup: THREE.Group;
  staircaseGroup: THREE.Group;
  ladderGroup: THREE.Group;
}

/**
 * Builds the 3D elevated 2nd-floor concrete slab, fascia edge trim, recessed pilotis pad,
 * structural concrete support pillars, internal staircase, and extended ABT aluminum ladder
 * for multi-story scenarios (OC-07 Sobrado Aurora).
 */
export function buildSecondFloorArchitecture(params: {
  bounds: SecondFloorBounds;
  staircaseTiles?: [GridPos, GridPos];
  truckPos: GridPos;
  ladderAccessPos?: GridPos;
  gridToWorldX: (gx: number) => number;
  gridToWorldZ: (gy: number) => number;
}): SecondFloorRenderParts {
  const { bounds, staircaseTiles, truckPos, ladderAccessPos, gridToWorldX, gridToWorldZ } = params;

  const root = new THREE.Group();
  root.name = 'second_floor_architecture';

  const slabGroup = new THREE.Group();
  slabGroup.name = 'second_floor_slab';
  const pillarsGroup = new THREE.Group();
  pillarsGroup.name = 'second_floor_pillars';
  const staircaseGroup = new THREE.Group();
  staircaseGroup.name = 'second_floor_staircase';
  const ladderGroup = new THREE.Group();
  ladderGroup.name = 'abt_extended_ladder';

  root.add(slabGroup, pillarsGroup, staircaseGroup, ladderGroup);

  const minWX = gridToWorldX(bounds.minX) - 0.5;
  const maxWX = gridToWorldX(bounds.maxX) + 0.5;
  const minWZ = gridToWorldZ(bounds.minY) - 0.5;
  const maxWZ = gridToWorldZ(bounds.maxY) + 0.5;

  const slabW = maxWX - minWX;
  const slabD = maxWZ - minWZ;
  const centerWX = (minWX + maxWX) / 2;
  const centerWZ = (minWZ + maxWZ) / 2;

  // Materials
  const concreteSlabMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.82,
    metalness: 0.08,
  });
  const fasciaEdgeMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.65,
    metalness: 0.22,
  });
  const soffitDarkMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.9,
    metalness: 0.05,
  });
  const pillarConcreteMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.76,
    metalness: 0.08,
  });
  const pillarBaseMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.72,
    metalness: 0.18,
  });
  const balconyRailMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.35,
    metalness: 0.68,
  });

  // 1. Elevated concrete structural slab directly underneath floor-2 tiles (top sits at SECOND_FLOOR_Y - 0.06)
  const slabThickness = 0.22;
  const slabCenterY = SECOND_FLOOR_Y - 0.06 - slabThickness / 2;
  const slabMesh = new THREE.Mesh(
    new THREE.BoxGeometry(slabW + 0.14, slabThickness, slabD + 0.14),
    concreteSlabMat,
  );
  slabMesh.position.set(centerWX, slabCenterY, centerWZ);
  slabMesh.castShadow = true;
  slabMesh.receiveShadow = true;
  slabGroup.add(slabMesh);

  // Subtle architectural fascia band along perimeter edge
  const fasciaMesh = new THREE.Mesh(
    new THREE.BoxGeometry(slabW + 0.2, 0.08, slabD + 0.2),
    fasciaEdgeMat,
  );
  fasciaMesh.position.set(centerWX, SECOND_FLOOR_Y - 0.12, centerWZ);
  slabGroup.add(fasciaMesh);

  // Recessed ground pilotis pad at y = 0.01 beneath the elevated 2nd floor
  const pilotisPad = new THREE.Mesh(
    new THREE.BoxGeometry(slabW - 0.1, 0.05, slabD - 0.1),
    soffitDarkMat,
  );
  pilotisPad.position.set(centerWX, 0.015, centerWZ);
  pilotisPad.receiveShadow = true;
  pillarsGroup.add(pilotisPad);

  // 2. Structural pillars supporting the elevated slab from y = 0 up to slab soffit
  const pillarHeight = SECOND_FLOOR_Y - 0.06 - slabThickness;
  const colXs = [minWX + 0.22, centerWX, maxWX - 0.22];
  const colZs = [minWZ + 0.22, maxWZ - 0.22];
  for (const px of colXs) {
    for (const pz of colZs) {
      const col = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, pillarHeight, 0.24),
        pillarConcreteMat,
      );
      col.position.set(px, pillarHeight / 2, pz);
      col.castShadow = true;
      col.receiveShadow = true;
      pillarsGroup.add(col);

      // Grounded plinth footing + top capital
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.32), pillarBaseMat);
      plinth.position.set(px, 0.07, pz);
      pillarsGroup.add(plinth);

      const capital = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.1, 0.32), pillarBaseMat);
      capital.position.set(px, pillarHeight - 0.05, pz);
      pillarsGroup.add(capital);
    }
  }

  // Safety balcony guardrail on the exposed west face of the 2nd floor (leaving staircase & ladder opening clear)
  const railZMid = (minWZ + maxWZ) / 2;
  const railPostMat = balconyRailMat;
  for (let gy = bounds.minY; gy <= bounds.maxY; gy++) {
    // Keep staircase landing and ladder balcony entry unobstructed
    const isStairRow = staircaseTiles && staircaseTiles[1].y === gy;
    const isLadderRow = ladderAccessPos && ladderAccessPos.y === gy;
    if (isStairRow || isLadderRow) continue;
    const wz = gridToWorldZ(gy);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.92), railPostMat);
    bar.position.set(minWX - 0.02, SECOND_FLOOR_Y + 0.42, wz);
    slabGroup.add(bar);
    const midBar = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.035, 0.92), railPostMat);
    midBar.position.set(minWX - 0.02, SECOND_FLOOR_Y + 0.22, wz);
    slabGroup.add(midBar);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.46, 0.06), railPostMat);
    post.position.set(minWX - 0.02, SECOND_FLOOR_Y + 0.22, wz + 0.42);
    slabGroup.add(post);
  }
  void railZMid;

  // 3. Internal Architectural Staircase connecting 1st floor tile to 2nd floor landing
  if (staircaseTiles) {
    const [baseTile, topTile] = staircaseTiles;
    const startX = gridToWorldX(baseTile.x) - 0.26;
    const startZ = gridToWorldZ(baseTile.y);
    const endX = gridToWorldX(topTile.x) - 0.46;
    const endZ = gridToWorldZ(topTile.y);
    buildInternalStaircaseMesh(staircaseGroup, new THREE.Vector3(startX, 0.04, startZ), new THREE.Vector3(endX, SECOND_FLOOR_Y, endZ));
  }

  // 4. Extended Aluminum ABT Ladder leaning from ABT-04 truck deck up to the 2nd floor balcony
  if (ladderAccessPos) {
    const startVec = new THREE.Vector3(
      gridToWorldX(truckPos.x) + 0.42,
      1.16,
      gridToWorldZ(truckPos.y) - 0.18,
    );
    const endVec = new THREE.Vector3(
      gridToWorldX(ladderAccessPos.x) - 0.42,
      SECOND_FLOOR_Y + 0.08,
      gridToWorldZ(ladderAccessPos.y) - 0.18,
    );
    buildExtendedAbtLadderMesh(ladderGroup, startVec, endVec);
  }

  return {
    root,
    slabGroup,
    pillarsGroup,
    staircaseGroup,
    ladderGroup,
  };
}

function buildInternalStaircaseMesh(
  parent: THREE.Group,
  start: THREE.Vector3,
  end: THREE.Vector3,
): void {
  const stepCount = 10;
  const stairWidth = 0.68;
  const delta = new THREE.Vector3().subVectors(end, start);
  const horizLen = Math.hypot(delta.x, delta.z);
  const totalRise = delta.y;
  const totalLen = delta.length();
  const yaw = Math.atan2(delta.z, delta.x);

  const stairPivot = new THREE.Group();
  stairPivot.position.copy(start);
  stairPivot.rotation.y = -yaw;
  parent.add(stairPivot);

  const treadMat = new THREE.MeshStandardMaterial({
    color: 0x9a6b43,
    roughness: 0.72,
    metalness: 0.08,
  });
  const nosingMat = new THREE.MeshBasicMaterial({
    color: 0xfacc15,
    toneMapped: false,
  });
  const stringerMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.46,
    metalness: 0.65,
  });
  const handrailMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.36,
    metalness: 0.72,
  });

  const stepDepth = Math.max(0.11, horizLen / stepCount);
  const stepRise = totalRise / stepCount;

  for (let i = 0; i < stepCount; i++) {
    const sx = (i + 0.5) * stepDepth;
    const sy = (i + 0.5) * stepRise;
    const tread = new THREE.Mesh(
      new THREE.BoxGeometry(stepDepth * 1.12, 0.075, stairWidth),
      treadMat,
    );
    tread.position.set(sx, sy, 0);
    tread.castShadow = true;
    tread.receiveShadow = true;
    stairPivot.add(tread);

    // Anti-slip high-vis yellow step edge strip
    const nosing = new THREE.Mesh(
      new THREE.BoxGeometry(0.025, 0.015, stairWidth * 0.92),
      nosingMat,
    );
    nosing.position.set(sx - stepDepth * 0.44, sy + 0.04, 0);
    stairPivot.add(nosing);
  }

  // Twin sloped steel stringer beams & handrails on both sides
  const slopeAngle = Math.atan2(totalRise, horizLen);
  for (const side of [-1, 1]) {
    const zOff = side * (stairWidth / 2 + 0.03);
    const stringer = new THREE.Mesh(
      new THREE.BoxGeometry(totalLen * 1.04, 0.14, 0.055),
      stringerMat,
    );
    stringer.position.set(horizLen / 2, totalRise / 2 - 0.05, zOff);
    stringer.rotation.z = slopeAngle;
    stringer.castShadow = true;
    stairPivot.add(stringer);

    const rail = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.02, totalLen * 1.02, 8),
      handrailMat,
    );
    rail.rotation.z = slopeAngle - Math.PI / 2;
    rail.position.set(horizLen / 2, totalRise / 2 + 0.36, zOff);
    stairPivot.add(rail);

    // 3 vertical handrail stanchions
    for (const frac of [0.1, 0.5, 0.9]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.38, 6), handrailMat);
      post.position.set(horizLen * frac, totalRise * frac + 0.18, zOff);
      stairPivot.add(post);
    }
  }
}

function buildExtendedAbtLadderMesh(
  parent: THREE.Group,
  start: THREE.Vector3,
  end: THREE.Vector3,
): void {
  const delta = new THREE.Vector3().subVectors(end, start);
  const length = delta.length();
  if (length < 0.2) return;

  const ladderPivot = new THREE.Group();
  ladderPivot.position.copy(start);
  ladderPivot.lookAt(end);
  parent.add(ladderPivot);

  const aluminumMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.28,
    metalness: 0.84,
  });
  const rungMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.32,
    metalness: 0.78,
  });
  const safetyAmberMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xd97706,
    emissiveIntensity: 0.35,
    roughness: 0.42,
    metalness: 0.45,
  });

  const railHalfW = 0.2;
  // Twin extended aluminum side rails along +Z (lookAt axis)
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(
      new THREE.BoxGeometry(0.045, 0.095, length + 0.25),
      aluminumMat,
    );
    rail.position.set(side * railHalfW, 0, length / 2);
    rail.castShadow = true;
    ladderPivot.add(rail);

    // Safety yellow upper rail tip
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.11, 0.36), safetyAmberMat);
    tip.position.set(side * railHalfW, 0, length - 0.1);
    ladderPivot.add(tip);
  }

  // Ladder rungs every 0.34 units along the span
  const rungCount = Math.max(8, Math.floor(length / 0.34));
  const rungGeo = new THREE.CylinderGeometry(0.017, 0.017, railHalfW * 2, 8);
  rungGeo.rotateZ(Math.PI / 2);
  for (let i = 1; i <= rungCount; i++) {
    const zPos = (i / (rungCount + 1)) * length;
    const rung = new THREE.Mesh(rungGeo, rungMat);
    rung.position.set(0, 0, zPos);
    ladderPivot.add(rung);
  }

  // Turntable pivot base mounted onto ABT truck roof deck
  const turretBase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.28, 0.16, 12),
    safetyAmberMat,
  );
  turretBase.position.set(start.x, start.y - 0.06, start.z);
  parent.add(turretBase);

  // Subtle glowing amber landing marker at the 2nd-floor ladder access point
  const landingRing = new THREE.Mesh(
    new THREE.RingGeometry(0.26, 0.36, 24),
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      toneMapped: false,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  landingRing.rotation.x = -Math.PI / 2;
  landingRing.position.set(end.x + 0.36, SECOND_FLOOR_Y + 0.032, end.z + 0.18);
  parent.add(landingRing);
}
