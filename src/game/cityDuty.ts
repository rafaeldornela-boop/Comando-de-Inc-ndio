import { MISSIONS, MissionBlueprint } from './missions';
import { buildWindState } from './tacticalDepth';
import { WindDirection } from './types';

export type DutyUrgency = 'moderada' | 'alta' | 'critica';

export interface CityDutyCall {
  id: string;
  missionId: string;
  occurrenceCode: string;
  title: string;
  district: string;
  address: string;
  urgency: DutyUrgency;
  severity: 1 | 2 | 3;
  callTime: string;
  summary: string;
  windDirection: WindDirection;
  windSpeedKmh: number;
  windLabel: string;
  prestigeBonus: number;
  proceduralSeed: number;
  /** Map coordinates in 0..100 percentage for the City Duty Map SVG */
  xPct: number;
  yPct: number;
  hasSecondFloor: boolean;
  previouslyCompleted: boolean;
}

export interface CityDutyBoard {
  day: number;
  shiftSeed: number;
  shiftLabel: string;
  weatherSummary: string;
  calls: CityDutyCall[];
}

interface DistrictAnchor {
  missionId: string;
  district: string;
  address: string;
  xPct: number;
  yPct: number;
  baseSummary: string;
}

const DISTRICT_ANCHORS: DistrictAnchor[] = [
  {
    missionId: 'residencia_almeida',
    district: 'Jardim Paulista',
    address: 'Rua das Acácias, 148',
    xPct: 24,
    yPct: 30,
    baseSummary: 'Fumaça densa em residência térrea com relato incerto de moradores.',
  },
  {
    missionId: 'padaria_central',
    district: 'Centro Comercial',
    address: 'Av. Tiradentes, 620',
    xPct: 48,
    yPct: 44,
    baseSummary: 'Princípio de incêndio em forno comercial e risco à galeria vizinha.',
  },
  {
    missionId: 'deposito_vertice',
    district: 'Distrito Industrial Vértice',
    address: 'Rod. Industrial km 4, Galpão 07',
    xPct: 79,
    yPct: 28,
    baseSummary: 'Galpão com carga mista, solventes e subestação elétrica energizada.',
  },
  {
    missionId: 'condominio_acacias',
    district: 'Alameda das Acácias',
    address: 'Alameda das Acácias, 90 · Bloco B',
    xPct: 34,
    yPct: 68,
    baseSummary: 'Incêndio em apartamento com fumaça no corredor comum e central de gás.',
  },
  {
    missionId: 'posto_horizonte',
    district: 'Perimetral Norte',
    address: 'Av. Perimetral Norte, 2.410',
    xPct: 66,
    yPct: 62,
    baseSummary: 'Fogo próximo à pista de bombas e tanques de combustível Classe B.',
  },
  {
    missionId: 'sitio_boa_vista',
    district: 'Zona Rural Boa Vista',
    address: 'Estrada Vicinal Boa Vista, km 9',
    xPct: 86,
    yPct: 76,
    baseSummary: 'Frente de fogo em vegetação seca avançando sobre sede e galpão.',
  },
  {
    missionId: 'sobrado_aurora',
    district: 'Bela Vista',
    address: 'Rua Aurora Paulista, 418',
    xPct: 18,
    yPct: 60,
    baseSummary: 'Sobrado de 2 pavimentos com moradores isolados na sacada superior.',
  },
];

const WIND_DIRS: WindDirection[] = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

function createLcg(seed: number): () => number {
  let s = (Math.abs(Math.floor(seed)) || 1) % 2147483647;
  return () => {
    s = (s * 48271) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Generates a deterministic tactical city duty board for the current day and shift seed.
 * Picks 5 to 6 active calls distributed across the city districts, each carrying a
 * procedural variation seed and forecasted wind conditions.
 */
export function generateCityDutyBoard(
  day: number,
  shiftSeed: number,
  completedMissions: Record<string, unknown> = {},
): CityDutyBoard {
  const rng = createLcg(day * 131 + shiftSeed * 977 + 19);
  const blueprintMap = new Map(MISSIONS.map((bp) => [bp.config.id, bp]));

  // Shuffle anchors deterministically while keeping 6 active calls for good district coverage
  const pool = [...DISTRICT_ANCHORS];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const selected = pool.slice(0, 6);

  const shiftHourBase = (Math.floor(rng() * 14) + 7) % 24;
  const shiftWeatherModes = [
    'Tempo seco · Umidade baixa (34%) · Vento moderado',
    'Frente fria · Rajadas variáveis nos corredores urbanos',
    'Noite abafada · Dispersão lenta de fumaça em áreas densas',
    'Rajadas fortes · Propagação acelerada em zonas abertas',
  ];
  const weatherSummary = shiftWeatherModes[Math.floor(rng() * shiftWeatherModes.length)];

  const calls: CityDutyCall[] = selected.map((anchor, idx) => {
    const bp = blueprintMap.get(anchor.missionId) ?? MISSIONS[0];
    const windDir = WIND_DIRS[Math.floor(rng() * WIND_DIRS.length)];
    const windSpeed = 8 + Math.floor(rng() * 24);
    const wind = buildWindState(windDir, windSpeed);

    const severityRoll = rng();
    const severity: 1 | 2 | 3 =
      bp.config.difficulty === 'Crítica' || severityRoll > 0.72
        ? 3
        : bp.config.difficulty === 'Alta' || severityRoll > 0.35
          ? 2
          : 1;
    const urgency: DutyUrgency =
      severity === 3 ? 'critica' : severity === 2 ? 'alta' : 'moderada';

    const hour = (shiftHourBase + idx * 2) % 24;
    const minute = Math.floor(rng() * 60);
    const callTime = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
    const proceduralSeed = Math.floor(rng() * 8999) + 1000;
    const prestigeBonus = severity === 3 ? 20 : severity === 2 ? 12 : 8;

    return {
      id: `duty_${day}_${shiftSeed}_${bp.config.id}`,
      missionId: bp.config.id,
      occurrenceCode: bp.config.occurrenceCode ?? `OC-0${idx + 1}`,
      title: bp.config.title,
      district: anchor.district,
      address: anchor.address,
      urgency,
      severity,
      callTime,
      summary: anchor.baseSummary,
      windDirection: wind.direction,
      windSpeedKmh: wind.speedKmh,
      windLabel: `${wind.direction} · ${wind.speedKmh} km/h`,
      prestigeBonus,
      proceduralSeed,
      xPct: anchor.xPct,
      yPct: anchor.yPct,
      hasSecondFloor: Boolean(bp.config.hasSecondFloor),
      previouslyCompleted: Boolean(completedMissions[bp.config.id]),
    };
  });

  // Sort critical first so the dispatch list highlights urgent calls
  const urgencyRank: Record<DutyUrgency, number> = { critica: 0, alta: 1, moderada: 2 };
  calls.sort((a, b) => urgencyRank[a.urgency] - urgencyRank[b.urgency]);

  return {
    day,
    shiftSeed,
    shiftLabel: `Plantão ${String(day).padStart(2, '0')} · Turno #${String((shiftSeed % 99) + 1).padStart(2, '0')}`,
    weatherSummary,
    calls,
  };
}

/**
 * Applies deterministic procedural variation to a MissionBlueprint without breaking
 * map layout, doors, victims, or safe-zone access:
 * - Updates RNG seed (changes fire spread rolls & wind shifts)
 * - Shifts/adds 1–2 secondary smoke/ember/fire pockets in interior tiles
 * - Annotates mission config with variation metadata
 */
export function applyProceduralVariationToBlueprint(
  blueprint: MissionBlueprint,
  variantSeed: number,
): MissionBlueprint {
  const safeSeed = Math.abs(Math.floor(variantSeed)) || 1047;
  const variantTag = `VAR-${String(safeSeed % 10000).padStart(4, '0')}`;

  return {
    ...blueprint,
    config: {
      ...blueprint.config,
      seed: (blueprint.config.seed + safeSeed * 17) % 100000,
      subtitle: `${blueprint.config.subtitle} · ${variantTag}`,
      uncertaintyHint: `[Variação Procedural ${variantTag}] ${
        blueprint.config.uncertaintyHint ??
        'Focos secundários, fumaça e regime de vento sofreram variação neste plantão.'
      }`,
    },
    createTiles: () => {
      const tiles = blueprint.createTiles();
      const rng = createLcg(safeSeed + blueprint.config.seed);

      // Collect safe candidate interior tiles (not safeZone, not exterior, not staircase/ladder)
      const candidates: Array<{ x: number; y: number }> = [];
      for (let y = 0; y < tiles.length; y++) {
        for (let x = 0; x < tiles[y].length; x++) {
          const t = tiles[y][x];
          if (
            t.roomType !== 'exterior' &&
            t.roomType !== 'safe_zone' &&
            !t.rubble &&
            !t.isStaircase &&
            !t.isLadderAccess &&
            t.fire === 0
          ) {
            candidates.push({ x, y });
          }
        }
      }

      if (candidates.length > 0) {
        // Add 1 secondary incipient fire or ember pocket + 2 smoke pockets
        const pick = () => {
          if (candidates.length === 0) return null;
          const idx = Math.floor(rng() * candidates.length);
          return candidates.splice(idx, 1)[0];
        };

        const fireSpot = pick();
        if (fireSpot) {
          const tile = tiles[fireSpot.y][fireSpot.x];
          if (tile.hazardFuel) {
            tile.smoke = Math.max(tile.smoke, 2);
            tile.ember = true;
          } else {
            tile.fire = 1;
            tile.smoke = Math.max(tile.smoke, 1);
          }
        }

        for (let i = 0; i < 2; i++) {
          const smokeSpot = pick();
          if (smokeSpot) {
            const tile = tiles[smokeSpot.y][smokeSpot.x];
            tile.smoke = Math.min(2, Math.max(tile.smoke, 1) + (rng() > 0.5 ? 1 : 0));
            if (i === 0 && tile.fire === 0) {
              tile.ember = true;
            }
          }
        }
      }

      return tiles;
    },
  };
}
