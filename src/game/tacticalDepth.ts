import {
  FireClass,
  MissionConfig,
  Tile,
  WindDirection,
  WindIntensity,
  WindState,
} from './types';

export interface FireClassMetadata {
  code: FireClass;
  label: string;
  shortLabel: string;
  description: string;
  tacticalHint: string;
  badgeClass: string;
}

export const FIRE_CLASS_CATALOG: Record<FireClass, FireClassMetadata> = {
  A: {
    code: 'A',
    label: 'Classe A · Sólidos',
    shortLabel: 'Classe A',
    description: 'Materiais sólidos combustíveis (madeira, estofados, papel, estrutura).',
    tacticalHint: 'Resfrie com Mangueira [W], Extintor [E] ou abafe com Espuma LGE [Y].',
    badgeClass: 'border-emerald-500/70 bg-emerald-500/15 text-emerald-200',
  },
  B: {
    code: 'B',
    label: 'Classe B · Inflamáveis',
    shortLabel: 'Classe B',
    description: 'Líquidos inflamáveis, solventes, óleo ou gás sob pressão.',
    tacticalHint: 'Priorize Espuma LGE [Y] para criar manta supressora e isole registros [J].',
    badgeClass: 'border-red-500/75 bg-red-500/15 text-red-200',
  },
  C: {
    code: 'C',
    label: 'Classe C · Elétrico',
    shortLabel: 'Classe C',
    description: 'Equipamento ou piso energizado com risco de choque elétrico.',
    tacticalHint: 'Desenergize o quadro com Isolar [J] antes de aplicar água ou espuma.',
    badgeClass: 'border-sky-400/75 bg-sky-500/15 text-sky-200',
  },
};

/**
 * Classifies a tile's active or potential fire class (A / B / C) according to NFPA / NBR firefighting doctrine.
 * Returns null only for completely inert non-combustible tiles without fire, fuel, gas, or electrical hazards.
 */
export function classifyTileFire(tile: Tile): FireClass | null {
  if (tile.electrified || (tile.electricalPanel && !tile.electricalShutoff)) {
    return 'C';
  }
  if (
    tile.hazardFuel ||
    (tile.gas ?? 0) > 0 ||
    tile.gasSourceKind === 'fuel' ||
    tile.combustible === 'hazardous'
  ) {
    return 'B';
  }
  if (tile.fire > 0 || tile.ember || tile.combustible !== 'none') {
    return 'A';
  }
  return null;
}

export const FOAM_CONFIG = {
  defaultTankLiters: 120,
  expandedTankLiters: 180,
  dischargeLiters: 30,
  waterMixLiters: 80,
  blanketTurns: 3,
} as const;

const WIND_DIRECTIONS: WindDirection[] = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

const WIND_VECTORS: Record<WindDirection, { dx: number; dy: number; angleDeg: number; ptLabel: string }> = {
  N: { dx: 0, dy: -1, angleDeg: 0, ptLabel: 'Norte' },
  NE: { dx: 0.707, dy: -0.707, angleDeg: 45, ptLabel: 'Nordeste' },
  E: { dx: 1, dy: 0, angleDeg: 90, ptLabel: 'Leste' },
  SE: { dx: 0.707, dy: 0.707, angleDeg: 135, ptLabel: 'Sudeste' },
  S: { dx: 0, dy: 1, angleDeg: 180, ptLabel: 'Sul' },
  SW: { dx: -0.707, dy: 0.707, angleDeg: 225, ptLabel: 'Sudoeste' },
  W: { dx: -1, dy: 0, angleDeg: 270, ptLabel: 'Oeste' },
  NW: { dx: -0.707, dy: -0.707, angleDeg: 315, ptLabel: 'Noroeste' },
};

export function classifyWindIntensity(speedKmh: number): WindIntensity {
  if (speedKmh >= 24) return 'forte';
  if (speedKmh >= 12) return 'moderado';
  return 'calmo';
}

export function buildWindState(direction: WindDirection, speedKmh: number): WindState {
  const clamped = Math.max(4, Math.min(42, Math.round(speedKmh)));
  const info = WIND_VECTORS[direction];
  const intensity = classifyWindIntensity(clamped);
  return {
    direction,
    speedKmh: clamped,
    intensity,
    angleDeg: info.angleDeg,
    label: `${info.ptLabel} (${direction}) · ${clamped} km/h`,
  };
}

export function createInitialWindForMission(mission: MissionConfig): WindState {
  const hash = Math.abs(Math.imul(mission.seed || 101, 2654435761)) >>> 0;
  const dir = WIND_DIRECTIONS[hash % WIND_DIRECTIONS.length];
  let baseSpeed = 10 + (hash % 11); // 10..20 km/h
  if (mission.scenarioType === 'rural') {
    baseSpeed = 22 + (hash % 12); // 22..33 km/h — brisk open-field wind
  } else if (mission.scenarioType === 'posto' || mission.scenarioType === 'sobrado') {
    baseSpeed = 14 + (hash % 12); // 14..25 km/h
  } else if (mission.scenarioType === 'residencia' || mission.scenarioType === 'comercial') {
    baseSpeed = 8 + (hash % 9); // 8..16 km/h
  }
  return buildWindState(dir, baseSpeed);
}

/**
 * Computes deterministic directional wind bonus on fire/smoke spread from a source tile toward (dx, dy).
 * Downwind spread receives a real tactical boost; upwind spread is slightly resisted.
 */
export function getWindSpreadBonus(
  wind: WindState | undefined,
  dx: number,
  dy: number,
): number {
  if (!wind || wind.speedKmh < 8) return 0;
  const vec = WIND_VECTORS[wind.direction];
  const dot = dx * vec.dx + dy * vec.dy;
  const strengthScale =
    wind.intensity === 'forte' ? 0.2 : wind.intensity === 'moderado' ? 0.12 : 0.05;
  if (dot > 0.35) return dot * strengthScale;
  if (dot < -0.35) return dot * (strengthScale * 0.45);
  return 0;
}

export function advanceWindForTurn(
  current: WindState | undefined,
  rngValue: number,
  turn: number,
): { wind: WindState; shifted: boolean } {
  const base = current ?? buildWindState('NE', 14);
  // Wind shifts subtly every 3 turns or on strong gusts
  if (turn <= 1 || turn % 3 !== 0) {
    return { wind: base, shifted: false };
  }
  const idx = WIND_DIRECTIONS.indexOf(base.direction);
  const deltaDir = rngValue < 0.35 ? -1 : rngValue > 0.65 ? 1 : 0;
  const nextDir = WIND_DIRECTIONS[(idx + deltaDir + WIND_DIRECTIONS.length) % WIND_DIRECTIONS.length];
  const speedDelta = Math.round((rngValue - 0.48) * 10);
  const nextWind = buildWindState(nextDir, base.speedKmh + speedDelta);
  const shifted = nextWind.direction !== base.direction || Math.abs(nextWind.speedKmh - base.speedKmh) >= 4;
  return { wind: nextWind, shifted };
}
