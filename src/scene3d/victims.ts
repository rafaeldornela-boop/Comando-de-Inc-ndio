import * as THREE from 'three';
import { PointOfInterest, VictimBodyType, VictimPose, VictimVisualProfile } from '../game/types';

export interface ArticulatedVictimVisual {
  group: THREE.Group;
  bodyRoot: THREE.Group;
  headGroup: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  injuryMarker: THREE.Group;
  stabilizedBlanket: THREE.Mesh;
  rubbleOverlay: THREE.Group;
  basePose: VictimPose;
  baseConscious: boolean;
  baseRightArmRotX: number;
  baseRightArmRotZ: number;
}

const DEFAULT_PROFILE: VictimVisualProfile = {
  bodyType: 'adult_male',
  pose: 'lying_back',
  shirtColor: '#3B82F6',
  pantsColor: '#334155',
  hairColor: '#291711',
  skinColor: '#E0B490',
  hairStyle: 'short',
  conscious: false,
};

function getBodyDimensions(bodyType: VictimBodyType) {
  switch (bodyType) {
    case 'adult_female':
      return {
        scale: 0.94,
        shoulderW: 0.22,
        torsoW: 0.2,
        torsoH: 0.29,
        torsoD: 0.13,
        hipW: 0.22,
        headR: 0.105,
        limbThick: 0.044,
        legLen: 0.22,
      };
    case 'child':
      return {
        scale: 0.72,
        shoulderW: 0.2,
        torsoW: 0.19,
        torsoH: 0.26,
        torsoD: 0.13,
        hipW: 0.19,
        headR: 0.125, // Proportionally larger head for unmistakable child silhouette
        limbThick: 0.042,
        legLen: 0.19,
      };
    case 'adult_male':
    default:
      return {
        scale: 1.0,
        shoulderW: 0.26,
        torsoW: 0.24,
        torsoH: 0.31,
        torsoD: 0.15,
        hipW: 0.22,
        headR: 0.108,
        limbThick: 0.05,
        legLen: 0.23,
      };
  }
}

function makePart(
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  pos: [number, number, number],
  rot?: [number, number, number],
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(pos[0], pos[1], pos[2]);
  if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/**
 * Builds an articulated low-poly human figure with proportional head, hair/cap,
 * neck, torso, pelvis, upper/lower arms, hands, thighs, calves, and shoes,
 * posed cleanly in one of 6 grounded emergency poses.
 */
export function createArticulatedVictimModel(
  profileInput?: VictimVisualProfile,
): ArticulatedVictimVisual {
  const profile = profileInput ?? DEFAULT_PROFILE;
  const dims = getBodyDimensions(profile.bodyType);

  const group = new THREE.Group();
  const bodyRoot = new THREE.Group();
  bodyRoot.scale.setScalar(dims.scale);
  group.add(bodyRoot);

  const shirtMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(profile.shirtColor),
    roughness: 0.82,
    metalness: 0.03,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(profile.pantsColor),
    roughness: 0.86,
    metalness: 0.04,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(profile.skinColor),
    roughness: 0.72,
    metalness: 0.04,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(profile.hairColor),
    roughness: 0.85,
    metalness: 0.05,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.88,
    metalness: 0.08,
  });

  // Pelvis / Hips root (origin of articulated figure in local upright coordinates)
  const pelvisGroup = new THREE.Group();
  bodyRoot.add(pelvisGroup);

  const pelvisMesh = makePart(
    new THREE.BoxGeometry(dims.hipW, 0.1, dims.torsoD),
    pantsMat,
    [0, 0, 0],
  );
  pelvisGroup.add(pelvisMesh);

  // Upper Torso Pivot
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.05, 0);
  pelvisGroup.add(torsoPivot);

  // Tapered chest + shoulder block
  const chest = makePart(
    new THREE.BoxGeometry(dims.torsoW, dims.torsoH, dims.torsoD),
    shirtMat,
    [0, dims.torsoH / 2, 0],
  );
  torsoPivot.add(chest);
  const shoulders = makePart(
    new THREE.BoxGeometry(dims.shoulderW, 0.085, dims.torsoD * 0.96),
    shirtMat,
    [0, dims.torsoH - 0.04, 0],
  );
  torsoPivot.add(shoulders);

  // Neck + Sculpted Head + Hair/Cap
  const headGroup = new THREE.Group();
  headGroup.position.set(0, dims.torsoH + 0.03, 0);
  torsoPivot.add(headGroup);

  headGroup.add(makePart(new THREE.CylinderGeometry(0.042, 0.048, 0.06, 8), skinMat, [0, 0.01, 0]));
  const headMesh = makePart(new THREE.SphereGeometry(dims.headR, 12, 10), skinMat, [0, dims.headR + 0.02, 0]);
  headMesh.scale.set(0.94, 1.06, 0.98);
  headGroup.add(headMesh);
  // Subtle nose/face cue so facing direction reads immediately
  headGroup.add(
    makePart(new THREE.BoxGeometry(0.03, 0.032, 0.03), skinMat, [0, dims.headR + 0.015, dims.headR * 0.92]),
  );

  // Hair / Cap variations
  const hairTopY = dims.headR + 0.035;
  if (profile.hairStyle === 'cap') {
    const capMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.72, metalness: 0.04 });
    headGroup.add(
      makePart(
        new THREE.SphereGeometry(dims.headR * 1.08, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.54),
        capMat,
        [0, hairTopY, -0.005],
      ),
    );
    headGroup.add(
      makePart(new THREE.BoxGeometry(dims.headR * 1.5, 0.025, 0.09), capMat, [0, hairTopY + 0.01, dims.headR * 0.85]),
    );
  } else {
    headGroup.add(
      makePart(
        new THREE.SphereGeometry(dims.headR * 1.07, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.58),
        hairMat,
        [0, hairTopY, -0.01],
      ),
    );
    if (profile.hairStyle === 'bun') {
      headGroup.add(makePart(new THREE.SphereGeometry(0.055, 8, 8), hairMat, [0, hairTopY + 0.03, -dims.headR * 0.95]));
    } else if (profile.hairStyle === 'long') {
      headGroup.add(
        makePart(
          new THREE.BoxGeometry(dims.headR * 1.9, 0.16, 0.09),
          hairMat,
          [0, dims.headR - 0.04, -dims.headR * 0.65],
        ),
      );
    }
  }

  // Helper to build articulated arm (upper arm + elbow + forearm + hand)
  const buildArm = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * (dims.shoulderW / 2 + 0.025), dims.torsoH - 0.045, 0);
    torsoPivot.add(pivot);

    pivot.add(
      makePart(new THREE.CapsuleGeometry(dims.limbThick * 0.85, 0.12, 4, 8), shirtMat, [0, -0.09, 0]),
    );
    const elbow = new THREE.Group();
    elbow.position.set(0, -0.17, 0);
    pivot.add(elbow);

    elbow.add(
      makePart(new THREE.CapsuleGeometry(dims.limbThick * 0.72, 0.11, 4, 8), skinMat, [0, -0.08, 0]),
    );
    elbow.add(makePart(new THREE.SphereGeometry(dims.limbThick * 0.75, 8, 6), skinMat, [0, -0.16, 0]));
    return { pivot, elbow };
  };

  // Helper to build articulated leg (thigh + knee + calf + shoe)
  const buildLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * (dims.hipW * 0.28), -0.04, 0);
    pelvisGroup.add(hip);

    hip.add(
      makePart(new THREE.CapsuleGeometry(dims.limbThick, dims.legLen * 0.62, 4, 8), pantsMat, [0, -dims.legLen * 0.5, 0]),
    );
    const knee = new THREE.Group();
    knee.position.set(0, -dims.legLen, 0);
    hip.add(knee);

    knee.add(
      makePart(new THREE.CapsuleGeometry(dims.limbThick * 0.88, dims.legLen * 0.6, 4, 8), pantsMat, [0, -dims.legLen * 0.5, 0]),
    );
    knee.add(
      makePart(new THREE.BoxGeometry(0.075, 0.055, 0.13), shoeMat, [0, -dims.legLen - 0.02, 0.03]),
    );
    return { hip, knee };
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);
  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  // Stabilized emerald thermal medical blanket (toggled when stabilized)
  const stabilizedBlanket = new THREE.Mesh(
    new THREE.BoxGeometry(dims.torsoW * 1.45, 0.045, 0.34),
    new THREE.MeshStandardMaterial({
      color: 0x34d399,
      emissive: 0x059669,
      emissiveIntensity: 0.32,
      roughness: 0.28,
      metalness: 0.45,
    }),
  );
  stabilizedBlanket.position.set(0, dims.torsoH * 0.45, dims.torsoD * 0.55);
  stabilizedBlanket.visible = false;
  torsoPivot.add(stabilizedBlanket);

  // Injury crimson cross / distress badge attached cleanly above figure
  const injuryMarker = new THREE.Group();
  const crossMat = new THREE.MeshBasicMaterial({ color: 0xef4444, toneMapped: false });
  injuryMarker.add(makePart(new THREE.BoxGeometry(0.14, 0.045, 0.03), crossMat, [0, 0, 0]));
  injuryMarker.add(makePart(new THREE.BoxGeometry(0.045, 0.14, 0.03), crossMat, [0, 0, 0]));
  injuryMarker.position.set(0.24, 0.52, 0);
  injuryMarker.visible = false;
  group.add(injuryMarker);

  // Trapped-under-rubble overlay beam/debris (only visible in trapped_rubble pose)
  const rubbleOverlay = new THREE.Group();
  const debrisStone = new THREE.MeshStandardMaterial({ color: 0x64605b, roughness: 0.92, metalness: 0.04 });
  const debrisBeam = new THREE.MeshStandardMaterial({ color: 0x57534e, roughness: 0.78, metalness: 0.32 });
  rubbleOverlay.add(makePart(new THREE.BoxGeometry(0.58, 0.08, 0.14), debrisBeam, [0.02, 0.16, 0.14], [0.1, 0.28, -0.06]));
  rubbleOverlay.add(makePart(new THREE.DodecahedronGeometry(0.11, 0), debrisStone, [-0.18, 0.1, 0.18]));
  rubbleOverlay.add(makePart(new THREE.DodecahedronGeometry(0.09, 0), debrisStone, [0.22, 0.09, 0.08]));
  rubbleOverlay.visible = false;
  group.add(rubbleOverlay);

  // === APPLY 1 OF 6 DISTINCT GROUNDED EMERGENCY POSES ===
  switch (profile.pose) {
    case 'lying_back': {
      pelvisGroup.position.set(0, 0.1, 0);
      pelvisGroup.rotation.set(-Math.PI / 2, 0, 0.2);
      headGroup.rotation.set(0.15, 0.18, 0);
      leftArm.pivot.rotation.set(0.15, 0, -0.65);
      leftArm.elbow.rotation.set(-0.35, 0, 0);
      rightArm.pivot.rotation.set(0.2, 0, 0.85);
      rightArm.elbow.rotation.set(-0.4, 0, 0);
      leftLeg.hip.rotation.set(-0.45, 0, -0.14);
      leftLeg.knee.rotation.set(0.75, 0, 0);
      rightLeg.hip.rotation.set(-0.22, 0, 0.18);
      rightLeg.knee.rotation.set(0.35, 0, 0);
      break;
    }

    case 'lying_side': {
      pelvisGroup.position.set(0, 0.13, 0);
      pelvisGroup.rotation.set(-Math.PI / 2, 0.15, Math.PI / 2 - 0.15);
      torsoPivot.rotation.set(0.12, 0.2, 0);
      headGroup.rotation.set(0.25, -0.2, -0.18);
      leftArm.pivot.rotation.set(-0.8, 0, -0.35);
      leftArm.elbow.rotation.set(-1.15, 0, 0);
      rightArm.pivot.rotation.set(-0.55, 0, 0.25);
      rightArm.elbow.rotation.set(-0.95, 0, 0);
      leftLeg.hip.rotation.set(-0.85, 0, -0.05);
      leftLeg.knee.rotation.set(1.35, 0, 0);
      rightLeg.hip.rotation.set(-0.55, 0, 0.12);
      rightLeg.knee.rotation.set(0.95, 0, 0);
      break;
    }

    case 'prone': {
      pelvisGroup.position.set(0, 0.1, 0);
      pelvisGroup.rotation.set(Math.PI / 2, 0, -0.3);
      headGroup.rotation.set(-0.1, 0.65, 0);
      leftArm.pivot.rotation.set(-2.3, 0, -0.45);
      leftArm.elbow.rotation.set(-0.7, 0, 0);
      rightArm.pivot.rotation.set(-1.7, 0, 0.65);
      rightArm.elbow.rotation.set(-0.9, 0, 0);
      leftLeg.hip.rotation.set(0.08, 0, -0.15);
      leftLeg.knee.rotation.set(0.18, 0, 0);
      rightLeg.hip.rotation.set(0.05, 0, 0.22);
      rightLeg.knee.rotation.set(0.12, 0, 0);
      break;
    }

    case 'seated_wall': {
      pelvisGroup.position.set(0, 0.1, -0.14);
      pelvisGroup.rotation.set(0, 0, 0);
      torsoPivot.rotation.set(-0.18, 0, 0);
      headGroup.rotation.set(0.25, 0.08, 0);
      leftArm.pivot.rotation.set(-0.72, 0, -0.15);
      leftArm.elbow.rotation.set(-0.85, 0, 0);
      rightArm.pivot.rotation.set(-0.9, 0, 0.22);
      rightArm.elbow.rotation.set(-0.95, 0, 0);
      // Legs bent forward on floor
      leftLeg.hip.rotation.set(-1.35, 0.2, -0.12);
      leftLeg.knee.rotation.set(1.15, 0, 0);
      rightLeg.hip.rotation.set(-1.3, -0.18, 0.14);
      rightLeg.knee.rotation.set(1.05, 0, 0);
      break;
    }

    case 'collapsed_emergency': {
      // Slumped on knees/one hand reaching forward in distress
      pelvisGroup.position.set(0, 0.16, -0.05);
      pelvisGroup.rotation.set(0.35, 0.25, 0.18);
      torsoPivot.rotation.set(0.58, 0, -0.15);
      headGroup.rotation.set(-0.25, -0.15, 0);
      leftArm.pivot.rotation.set(-1.1, 0, -0.2);
      leftArm.elbow.rotation.set(-0.35, 0, 0);
      rightArm.pivot.rotation.set(-1.9, 0, 0.35);
      rightArm.elbow.rotation.set(-0.4, 0, 0);
      leftLeg.hip.rotation.set(-1.45, 0, -0.2);
      leftLeg.knee.rotation.set(1.7, 0, 0);
      rightLeg.hip.rotation.set(-1.15, 0, 0.25);
      rightLeg.knee.rotation.set(1.45, 0, 0);
      break;
    }

    case 'trapped_rubble': {
      pelvisGroup.position.set(0, 0.1, -0.06);
      pelvisGroup.rotation.set(-Math.PI / 2, 0, 0);
      torsoPivot.rotation.set(0.35, 0, 0); // Slightly propped torso looking toward legs
      headGroup.rotation.set(0.28, 0, 0);
      leftArm.pivot.rotation.set(-0.4, 0, -0.5);
      leftArm.elbow.rotation.set(-0.6, 0, 0);
      rightArm.pivot.rotation.set(-1.3, 0, 0.45);
      rightArm.elbow.rotation.set(-0.45, 0, 0);
      leftLeg.hip.rotation.set(-0.08, 0, -0.1);
      rightLeg.hip.rotation.set(-0.06, 0, 0.12);
      rubbleOverlay.visible = true;
      break;
    }
  }

  return {
    group,
    bodyRoot,
    headGroup,
    leftArmPivot: leftArm.pivot,
    rightArmPivot: rightArm.pivot,
    injuryMarker,
    stabilizedBlanket,
    rubbleOverlay,
    basePose: profile.pose,
    baseConscious: Boolean(profile.conscious),
    baseRightArmRotX: rightArm.pivot.rotation.x,
    baseRightArmRotZ: rightArm.pivot.rotation.z,
  };
}

/**
 * Updates visual indicators on an articulated victim to reflect real gameplay condition:
 * Trapped under rubble (cleared on extrication), active injury/bleeding, and APH stabilization.
 */
export function updateVictimConditionVisuals(
  visual: ArticulatedVictimVisual,
  poi: PointOfInterest,
): void {
  const isCriticalOrBleeding =
    Boolean(poi.bleeding && !poi.hemorrhageControlled) ||
    (!poi.stabilized && (poi.clinicalCondition === 'grave' || poi.clinicalCondition === 'critico' || poi.health <= 58));
  visual.injuryMarker.visible = isCriticalOrBleeding;
  visual.stabilizedBlanket.visible = Boolean(poi.stabilized || poi.transportPrepared);
  // Hide debris beams immediately once technical rescue frees a trapped victim
  visual.rubbleOverlay.visible = Boolean(poi.trappedInRubble || poi.behaviorState === 'trapped');
}

/**
 * Continuous 3D animation reflecting real victim behavior state:
 * panicked agitation, disoriented looking, escorted walking bob, calm cooperative waiting,
 * injured guarded stillness, trapped reaching, or unconscious stillness.
 */
export function animateArticulatedVictim(
  visual: ArticulatedVictimVisual,
  poi: PointOfInterest,
  t: number,
  seedOffset: number,
): void {
  const behavior = poi.behaviorState;
  const conscious =
    behavior !== 'incapacitated' &&
    (behavior !== undefined ? true : visual.baseConscious && poi.health > 40);

  if (poi.escortedBy || behavior === 'seeking_exit') {
    // Walking cadence while being escorted or heading toward exit
    visual.bodyRoot.position.y = Math.abs(Math.sin(t * 9.5 + seedOffset)) * 0.045;
    visual.rightArmPivot.rotation.x = visual.baseRightArmRotX + Math.sin(t * 9.5 + seedOffset) * 0.25;
    visual.leftArmPivot.rotation.x = -Math.sin(t * 9.5 + seedOffset) * 0.2;
    visual.headGroup.rotation.y = Math.sin(t * 2.4 + seedOffset) * 0.08;
  } else if (behavior === 'panicked') {
    // Agitated rapid hand waving & darting head glances
    visual.bodyRoot.position.y = Math.abs(Math.sin(t * 7.2 + seedOffset)) * 0.02;
    visual.rightArmPivot.rotation.x = visual.baseRightArmRotX - 0.35 + Math.sin(t * 8.5 + seedOffset) * 0.34;
    visual.leftArmPivot.rotation.x = -0.25 + Math.cos(t * 7.8 + seedOffset) * 0.24;
    visual.headGroup.rotation.y = Math.sin(t * 5.2 + seedOffset) * 0.34;
  } else if (behavior === 'disoriented') {
    // Confused slow looking around & hesitant sway
    visual.bodyRoot.position.y = 0;
    visual.rightArmPivot.rotation.x = visual.baseRightArmRotX - 0.1 + Math.sin(t * 2.1 + seedOffset) * 0.14;
    visual.headGroup.rotation.y = Math.sin(t * 1.4 + seedOffset) * 0.42;
  } else if (behavior === 'trapped') {
    // Reaching out urgently from beneath debris
    visual.bodyRoot.position.y = 0;
    visual.rightArmPivot.rotation.x = visual.baseRightArmRotX - 0.25 + Math.sin(t * 4.5 + seedOffset) * 0.22;
    visual.headGroup.rotation.y = Math.sin(t * 2.2 + seedOffset) * 0.16;
  } else if (conscious) {
    // Calm cooperative or injured_limited gentle breathing/signaling
    visual.bodyRoot.position.y = 0;
    const amp = behavior === 'injured_limited' ? 0.1 : 0.2;
    visual.rightArmPivot.rotation.x = visual.baseRightArmRotX - 0.14 + Math.sin(t * 3.2 + seedOffset) * amp;
    visual.headGroup.rotation.y = Math.sin(t * 1.6 + seedOffset) * 0.12;
  } else {
    // Unconscious / incapacitated stillness
    visual.bodyRoot.position.y = 0;
    visual.rightArmPivot.rotation.x = visual.baseRightArmRotX;
    visual.headGroup.rotation.y = 0;
  }

  if (visual.injuryMarker.visible) {
    visual.injuryMarker.position.y = 0.54 + Math.sin(t * 4.2 + seedOffset) * 0.04;
    visual.injuryMarker.rotation.y = t * 1.8;
  }
}

/**
 * Builds a compact fireman-carry human figure mounted over a firefighter's shoulder/back
 * so the carried victim visually accompanies the rescuer across the 3D map.
 */
export function createCarriedVictimModel(profileInput?: VictimVisualProfile): THREE.Group {
  const profile = profileInput ?? DEFAULT_PROFILE;
  const dims = getBodyDimensions(profile.bodyType);
  const carryGroup = new THREE.Group();
  const s = dims.scale * 0.86;
  carryGroup.scale.setScalar(s);

  const shirtMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(profile.shirtColor), roughness: 0.82 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(profile.pantsColor), roughness: 0.86 });
  const skinMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(profile.skinColor), roughness: 0.72 });
  const hairMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(profile.hairColor), roughness: 0.85 });

  // Torso draped horizontally across rescuer's shoulders
  carryGroup.add(makePart(new THREE.BoxGeometry(0.42, 0.16, 0.19), shirtMat, [0, 0.04, 0]));
  // Head & hair resting on right shoulder side
  carryGroup.add(makePart(new THREE.SphereGeometry(dims.headR * 1.05, 10, 8), skinMat, [0.27, 0.02, 0.03]));
  carryGroup.add(
    makePart(
      new THREE.SphereGeometry(dims.headR * 1.1, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.58),
      hairMat,
      [0.28, 0.05, 0.03],
    ),
  );
  // Arms hanging safely forward/down
  carryGroup.add(makePart(new THREE.CapsuleGeometry(0.04, 0.2, 4, 6), shirtMat, [0.16, -0.1, 0.1], [0.25, 0, -0.2]));
  carryGroup.add(makePart(new THREE.CapsuleGeometry(0.04, 0.18, 4, 6), skinMat, [0.16, -0.2, -0.06], [-0.2, 0, 0.15]));
  // Legs tucked over left shoulder side
  carryGroup.add(makePart(new THREE.CapsuleGeometry(0.052, 0.24, 4, 6), pantsMat, [-0.24, -0.08, 0.06], [0.25, 0, 0.35]));
  carryGroup.add(makePart(new THREE.CapsuleGeometry(0.052, 0.24, 4, 6), pantsMat, [-0.24, -0.08, -0.05], [-0.15, 0, 0.35]));

  return carryGroup;
}
