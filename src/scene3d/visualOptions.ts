import { GridPos, TacticalGameState, Tile, TurnEvent } from '../game/types';

export type FloorViewFilter = 'all' | 1 | 2;

export interface SceneVisualOptions {
  showThreatOverlay: boolean;
  colorblindMode: boolean;
}

export const DEFAULT_SCENE_VISUAL_OPTIONS: SceneVisualOptions = {
  showThreatOverlay: false,
  colorblindMode: false,
};

export interface TacticalColorPalette {
  moveHighlight: number;
  actionHighlight: number;
  dangerHighlight: number;
  selectedUnitRing: number;
  activeUnitRing: number;
  threatFire: number;
  threatRadiant: number;
  threatGas: number;
  threatElectric: number;
  threatStructure: number;
  victimHealthy: number;
  victimCritical: number;
  victimStabilized: number;
  doorClosed: number;
  doorLocked: number;
  doorOpen: number;
  flirWave: number;
  flirSignature: number;
}

const STANDARD_PALETTE: TacticalColorPalette = {
  moveHighlight: 0x38bdf8,
  actionHighlight: 0xf59e0b,
  dangerHighlight: 0xef4444,
  selectedUnitRing: 0xfacc15,
  activeUnitRing: 0x38bdf8,
  threatFire: 0xef4444,
  threatRadiant: 0xf97316,
  threatGas: 0x22c55e,
  threatElectric: 0xfacc15,
  threatStructure: 0xa855f7,
  victimHealthy: 0x22c55e,
  victimCritical: 0xef4444,
  victimStabilized: 0x38bdf8,
  doorClosed: 0xd97706,
  doorLocked: 0xdc2626,
  doorOpen: 0x16a34a,
  flirWave: 0x38bdf8,
  flirSignature: 0xf97316,
};

/**
 * Okabe-Ito high-contrast colorblind-safe tactical palette (avoids red/green confusion).
 */
const COLORBLIND_PALETTE: TacticalColorPalette = {
  moveHighlight: 0x56b4e9, // Sky blue
  actionHighlight: 0xe69f00, // Vivid amber-orange
  dangerHighlight: 0xd55e00, // Vermilion
  selectedUnitRing: 0xf0e442, // High-contrast yellow
  activeUnitRing: 0x56b4e9, // Sky blue
  threatFire: 0xd55e00, // Vermilion
  threatRadiant: 0xe69f00, // Orange
  threatGas: 0xcc79a7, // Reddish purple (distinct from sky blue/orange)
  threatElectric: 0xf0e442, // Bright yellow
  threatStructure: 0x0072b2, // Deep royal blue
  victimHealthy: 0x56b4e9, // Sky blue
  victimCritical: 0xd55e00, // Vermilion
  victimStabilized: 0x0072b2, // Royal blue
  doorClosed: 0xe69f00, // Orange
  doorLocked: 0xcc79a7, // Magenta-purple
  doorOpen: 0x56b4e9, // Sky blue
  flirWave: 0x56b4e9,
  flirSignature: 0xf0e442,
};

export function getTacticalPalette(colorblindMode: boolean): TacticalColorPalette {
  return colorblindMode ? COLORBLIND_PALETTE : STANDARD_PALETTE;
}

export type TileThreatKind = 'none' | 'fire' | 'radiant' | 'gas' | 'electric' | 'structure';

export interface TileThreatAssessment {
  kind: TileThreatKind;
  intensity: number; // 0..1
}

export function evaluateTileThreat(state: TacticalGameState, tile: Tile): TileThreatAssessment {
  if (tile.fire >= 1) {
    return { kind: 'fire', intensity: Math.min(1, 0.45 + tile.fire * 0.18) };
  }
  const gasLevel = tile.gas ?? 0;
  if (gasLevel > 0 || tile.hazardFuel) {
    return { kind: 'gas', intensity: gasLevel >= 2 || tile.hazardFuel ? 0.9 : 0.65 };
  }
  if (tile.electrified || (tile.electricalPanel && !tile.electricalShutoff && (tile.fire > 0 || tile.smoke >= 2))) {
    return { kind: 'electric', intensity: 0.85 };
  }
  if (tile.structuralDamage >= 2 || tile.rubble) {
    return { kind: 'structure', intensity: tile.rubble ? 0.9 : 0.72 };
  }

  // Check radiant heat / flashover proximity from adjacent high-intensity fire
  const dirs = [
    { dx: 1, dy: 0 },
    { dx: -1, dy: 0 },
    { dx: 0, dy: 1 },
    { dx: 0, dy: -1 },
  ];
  for (const { dx, dy } of dirs) {
    const nx = tile.x + dx;
    const ny = tile.y + dy;
    if (nx < 0 || ny < 0 || nx >= state.width || ny >= state.height) continue;
    const nb = state.tiles[ny][nx];
    if (nb.fire >= 2) {
      return { kind: 'radiant', intensity: nb.fire >= 3 ? 0.82 : 0.58 };
    }
  }

  if (tile.ember || tile.smoke >= 3) {
    return { kind: 'radiant', intensity: 0.46 };
  }

  return { kind: 'none', intensity: 0 };
}

export interface CriticalFocusCandidate {
  pos: GridPos;
  shakeTrauma: number;
  holdDurationMs: number;
  priority: number;
}

export function pickCriticalFocusEvent(events: TurnEvent[]): CriticalFocusCandidate | null {
  let best: CriticalFocusCandidate | null = null;

  for (const ev of events) {
    if (!ev.pos) continue;
    let priority = 0;
    let shakeTrauma = 0;
    let holdDurationMs = 950;

    if (ev.kind === 'gas_explosion') {
      priority = 100;
      shakeTrauma = 0.82;
      holdDurationMs = 1250;
    } else if (ev.kind === 'rubble_fall' || ev.kind === 'structure_damage') {
      priority = 95;
      shakeTrauma = 0.78;
      holdDurationMs = 1200;
    } else if (ev.kind === 'flashover') {
      priority = 90;
      shakeTrauma = 0.62;
      holdDurationMs = 1150;
    } else if (ev.kind === 'firefighter_down' || ev.kind === 'victim_lost') {
      priority = 85;
      shakeTrauma = 0.45;
      holdDurationMs = 1100;
    } else if (ev.kind === 'neighbor_spread' || ev.kind === 'electrical_shock' || ev.kind === 'electrical_spark') {
      priority = 75;
      shakeTrauma = 0.42;
      holdDurationMs = 1000;
    } else if (ev.severity === 'critical') {
      priority = 70;
      shakeTrauma = 0.36;
      holdDurationMs = 950;
    }

    if (priority > 0 && (!best || priority > best.priority)) {
      best = {
        pos: { x: ev.pos.x, y: ev.pos.y },
        shakeTrauma,
        holdDurationMs,
        priority,
      };
    }
  }

  return best;
}

export type FirefighterActionAnimKind = 'none' | 'water' | 'breach' | 'thermal' | 'aid';

export interface FirefighterLimbPose {
  leftLegRotX: number;
  rightLegRotX: number;
  leftArmRotX: number;
  rightArmRotX: number;
  rightArmRotZ: number;
  bodyBobY: number;
}

/**
 * Pure kinematic pose solver for firefighter legs & arms during walking, carrying, or action animations.
 */
export function computeFirefighterLimbPose(params: {
  moving: boolean;
  walkPhase: number;
  carrying: boolean;
  actionKind: FirefighterActionAnimKind;
  actionProgress: number; // 0..1 when active
  incapacitated: boolean;
}): FirefighterLimbPose {
  if (params.incapacitated) {
    return {
      leftLegRotX: 0.15,
      rightLegRotX: -0.1,
      leftArmRotX: -0.35,
      rightArmRotX: -0.25,
      rightArmRotZ: 0.18,
      bodyBobY: 0,
    };
  }

  let leftLegRotX = 0;
  let rightLegRotX = 0;
  let leftArmRotX = 0;
  let rightArmRotX = 0;
  let rightArmRotZ = 0;
  let bodyBobY = 0;

  if (params.moving) {
    const stride = Math.sin(params.walkPhase);
    leftLegRotX = stride * 0.64;
    rightLegRotX = -stride * 0.64;
    bodyBobY = Math.abs(Math.cos(params.walkPhase)) * 0.055;

    if (params.carrying) {
      // Arms raised forward/upward supporting carried victim on shoulder
      leftArmRotX = -1.25;
      rightArmRotX = -1.25;
    } else {
      leftArmRotX = -stride * 0.48;
      rightArmRotX = stride * 0.48;
    }
  } else if (params.carrying) {
    leftArmRotX = -1.18;
    rightArmRotX = -1.18;
  }

  // Action animation overrides arm posture smoothly across 0..1
  if (params.actionKind !== 'none' && params.actionProgress >= 0 && params.actionProgress <= 1) {
    const p = params.actionProgress;
    const envelope = Math.sin(p * Math.PI); // 0 -> 1 -> 0 smooth pulse

    if (params.actionKind === 'water') {
      const recoil = Math.sin(p * Math.PI * 6) * 0.08;
      leftArmRotX = -1.05 * envelope + recoil;
      rightArmRotX = -1.18 * envelope - recoil;
    } else if (params.actionKind === 'breach') {
      // Wind-up overhead then decisive downward axe chop
      const chopAngle = p < 0.35
        ? -2.2 * (p / 0.35)
        : -2.2 + 2.65 * Math.min(1, (p - 0.35) / 0.4);
      rightArmRotX = chopAngle * Math.min(1, (1 - p) * 3.5);
      rightArmRotZ = -0.22 * envelope;
      leftArmRotX = -0.75 * envelope;
    } else if (params.actionKind === 'thermal') {
      // Raise FLIR camera and sweep horizontally
      rightArmRotX = -1.25 * envelope;
      rightArmRotZ = Math.sin(p * Math.PI * 2) * 0.38;
      leftArmRotX = -0.35 * envelope;
    } else if (params.actionKind === 'aid') {
      // Reach forward & stabilize/connect hose
      leftArmRotX = -0.85 * envelope;
      rightArmRotX = -0.92 * envelope;
    }
  }

  return {
    leftLegRotX,
    rightLegRotX,
    leftArmRotX,
    rightArmRotX,
    rightArmRotZ,
    bodyBobY,
  };
}
