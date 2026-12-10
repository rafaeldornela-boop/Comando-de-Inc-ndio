import {
  CARDINAL_DIRS,
  getEdge,
  inBounds,
  isEdgePassableForMovement,
  isEdgeVenting,
  isSafeZoneTile,
  manhattan,
} from './map';
import {
  Firefighter,
  FirefighterOperationalCondition,
  GridPos,
  PointOfInterest,
  ScbaStatusLevel,
  TacticalGameState,
  TriagePriority,
  TurnEvent,
  VictimBehaviorState,
  VictimClinicalCondition,
} from './types';

// Deterministic linear congruential generator matching fire.ts
function nextRand(seed: number): { value: number; nextSeed: number } {
  const nextSeed = (seed * 1664525 + 1013904223) >>> 0;
  return { value: nextSeed / 4294967296, nextSeed };
}

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export const VICTIM_BEHAVIOR_LABEL: Record<VictimBehaviorState, string> = {
  panicked: 'Em pânico',
  disoriented: 'Desorientada',
  cooperative: 'Consciente e cooperativa',
  incapacitated: 'Incapacitada',
  trapped: 'Presa em escombros',
  injured_limited: 'Ferida (mobilidade reduzida)',
  seeking_exit: 'Em busca de saída',
};

export const VICTIM_CLINICAL_LABEL: Record<VictimClinicalCondition, string> = {
  estavel: 'Estável',
  atencao: 'Atenção',
  grave: 'Grave',
  critico: 'Crítico',
};

export const TRIAGE_PRIORITY_LABEL: Record<TriagePriority, string> = {
  imediata: 'Prioridade Imediata (Vermelha)',
  urgente: 'Prioridade Urgente (Amarela)',
  estavel: 'Prioridade Estável (Verde)',
};

export const TRIAGE_PRIORITY_SHORT: Record<TriagePriority, string> = {
  imediata: 'Vermelha · Imediata',
  urgente: 'Amarela · Urgente',
  estavel: 'Verde · Estável',
};

export const FF_CONDITION_LABEL: Record<FirefighterOperationalCondition, string> = {
  normal: 'Normal',
  cansado: 'Cansado',
  exposto: 'Exposto',
  ferido: 'Ferido',
  incapacitado: 'Incapacitado',
};

export const SCBA_STATUS_LABEL: Record<ScbaStatusLevel, string> = {
  cheio: 'Cheio',
  adequado: 'Adequado',
  atencao: 'Baixo',
  critico: 'Crítico',
  esgotado: 'Esgotado',
};

/**
 * Translates internal victim vitals & exposures into a legible clinical state.
 * Never exposes artificial clinical percentages to the player.
 */
export function deriveVictimClinicalCondition(poi: PointOfInterest): VictimClinicalCondition {
  if (poi.lost || poi.health <= 32) return 'critico';

  const smokeExp = poi.smokeExposure ?? 0;
  const heatExp = poi.heatExposure ?? 0;
  const exposurePenalty = (smokeExp >= 60 || heatExp >= 55 ? 12 : 0) + (poi.bleeding && !poi.hemorrhageControlled ? 10 : 0);
  const effective = poi.health - exposurePenalty;

  if (effective <= 34) return 'critico';
  if (effective <= 58) return 'grave';
  if (effective <= 80 || poi.bleeding || poi.wounded || smokeExp >= 25 || heatExp >= 25) {
    return 'atencao';
  }
  return 'estavel';
}

export function deriveTriagePriority(poi: PointOfInterest): TriagePriority {
  const cond = deriveVictimClinicalCondition(poi);
  if (cond === 'critico' || cond === 'grave' || (poi.bleeding && !poi.hemorrhageControlled) || poi.trappedInRubble) {
    return 'imediata';
  }
  if (cond === 'atencao' || poi.wounded || poi.behaviorState === 'incapacitated') {
    return 'urgente';
  }
  return 'estavel';
}

export type VictimMobilityMode = 'trapped' | 'must_carry' | 'assisted_walk' | 'can_escort';

export function getVictimMobilityMode(poi: PointOfInterest): VictimMobilityMode {
  if (poi.trappedInRubble || poi.behaviorState === 'trapped') return 'trapped';
  if (
    poi.behaviorState === 'incapacitated' ||
    poi.health <= 35 ||
    poi.victimProfile?.conscious === false
  ) {
    return 'must_carry';
  }
  if (poi.behaviorState === 'injured_limited' && !poi.woundTreated) {
    return 'assisted_walk';
  }
  return 'can_escort';
}

export function getVictimMobilityLabel(poi: PointOfInterest): string {
  const mode = getVictimMobilityMode(poi);
  switch (mode) {
    case 'trapped':
      return 'Imobilizada por escombros (requer desencarceramento)';
    case 'must_carry':
      return 'Não caminha (requer transporte)';
    case 'assisted_walk':
      return 'Mobilidade reduzida (requer auxílio para caminhar)';
    case 'can_escort':
      return poi.escortedBy
        ? 'Caminhando acompanhada pela guarnição'
        : 'Capaz de caminhar acompanhada';
  }
}

export function getVictimCareNeeds(poi: PointOfInterest): string[] {
  const needs: string[] = [];
  if (poi.trappedInRubble || poi.behaviorState === 'trapped') {
    needs.push('Desencarceramento técnico (Arrombar)');
  }
  if (!poi.triageEvaluated) {
    needs.push('Avaliação clínica / Triagem APH');
  }
  if (poi.bleeding && !poi.hemorrhageControlled) {
    needs.push('Controle de hemorragia');
  }
  if (poi.wounded && !poi.woundTreated) {
    needs.push('Curativo e apoio de mobilidade');
  }
  if (poi.behaviorState === 'panicked' || poi.behaviorState === 'disoriented') {
    needs.push('Orientação e acalmar vítima');
  }
  if (!poi.stabilized && deriveVictimClinicalCondition(poi) !== 'estavel') {
    needs.push('Estabilização pré-hospitalar');
  }
  if (!poi.transportPrepared && getVictimMobilityMode(poi) === 'must_carry') {
    needs.push('Preparo para transporte seguro');
  }
  if (needs.length === 0) {
    needs.push('Pronta para condução à Zona Segura');
  }
  return needs;
}

/**
 * Hydrates initial behavioral states, trauma flags, and clinical conditions for all victims
 * in a mission so every occurrence presents distinct human profiles without breaking existing maps.
 */
export function hydrateMissionPois(pois: PointOfInterest[]): PointOfInterest[] {
  return pois.map((poi) => {
    if (poi.kind !== 'victim') return { ...poi, pos: { ...poi.pos } };

    // Preserve explicit test/custom behaviorState if already populated
    if (poi.behaviorState && poi.clinicalCondition) {
      return {
        ...poi,
        pos: { ...poi.pos },
        smokeExposure: poi.smokeExposure ?? 0,
        heatExposure: poi.heatExposure ?? 0,
        hazardExposureTurns: poi.hazardExposureTurns ?? 0,
      };
    }

    const pose = poi.victimProfile?.pose ?? 'lying_back';
    const conscious = poi.victimProfile?.conscious ?? false;
    const desc = `${poi.name} ${poi.description}`.toLowerCase();
    const hash = hashString(poi.id);

    let behaviorState: VictimBehaviorState = 'incapacitated';
    let trappedInRubble = false;
    let bleeding = false;
    let wounded = false;

    if (pose === 'trapped_rubble' || desc.includes('escombro') || desc.includes('ferragem') || desc.includes('preso sob')) {
      behaviorState = 'trapped';
      trappedInRubble = true;
      wounded = true;
      bleeding = true;
    } else if (!conscious || pose === 'lying_back' || pose === 'prone') {
      behaviorState = 'incapacitated';
      wounded = poi.health <= 80;
      bleeding = poi.health <= 72 || desc.includes('ferid') || desc.includes('esmag') || desc.includes('desmai');
    } else {
      // Conscious victims exhibit rich, differentiated behavioral profiles
      if (desc.includes('criança') || desc.includes('filho') || desc.includes('desorient') || desc.includes('pânico')) {
        behaviorState = hash % 2 === 0 ? 'panicked' : 'disoriented';
      } else if (desc.includes('tornozelo') || desc.includes('ferid') || desc.includes('queimad') || pose === 'collapsed_emergency') {
        behaviorState = 'injured_limited';
        wounded = true;
        bleeding = hash % 2 === 0;
      } else if (desc.includes('saída') || desc.includes('corredor') || desc.includes('fuga') || desc.includes('varanda')) {
        behaviorState = 'seeking_exit';
      } else {
        const consciousPool: VictimBehaviorState[] = [
          'panicked',
          'disoriented',
          'cooperative',
          'injured_limited',
          'seeking_exit',
        ];
        behaviorState = consciousPool[hash % consciousPool.length];
        if (behaviorState === 'injured_limited') {
          wounded = true;
          bleeding = poi.health <= 85;
        }
      }
    }

    const hydrated: PointOfInterest = {
      ...poi,
      pos: { ...poi.pos },
      behaviorState: poi.behaviorState ?? behaviorState,
      trappedInRubble: poi.trappedInRubble ?? trappedInRubble,
      bleeding: poi.bleeding ?? bleeding,
      hemorrhageControlled: poi.hemorrhageControlled ?? false,
      wounded: poi.wounded ?? wounded,
      woundTreated: poi.woundTreated ?? false,
      transportPrepared: poi.transportPrepared ?? false,
      triageEvaluated: poi.triageEvaluated ?? false,
      triagePriority: poi.triagePriority ?? null,
      escortedBy: poi.escortedBy ?? null,
      smokeExposure: poi.smokeExposure ?? 0,
      heatExposure: poi.heatExposure ?? 0,
      hazardExposureTurns: poi.hazardExposureTurns ?? 0,
      referredForCare: poi.referredForCare ?? false,
      abandonedInHazard: poi.abandonedInHazard ?? false,
      calmedByTeam: poi.calmedByTeam ?? false,
    };

    hydrated.clinicalCondition = deriveVictimClinicalCondition(hydrated);
    return hydrated;
  });
}

/**
 * Computes the legible SCBA/EPR reserve level for a firefighter.
 */
export function getScbaStatusLevel(ff: Firefighter): ScbaStatusLevel {
  if (ff.air <= 0) return 'esgotado';
  if (ff.air <= 20) return 'critico';
  if (ff.air <= 40) return 'atencao';
  if (ff.air <= 75) return 'adequado';
  return 'cheio';
}

export function isScbaActive(ff: Firefighter): boolean {
  const scba = ff.equipment.find((e) => e.kind === 'scba');
  return Boolean(scba && scba.active !== false && ff.air > 0);
}

/**
 * Derives the 5-state operational condition of a firefighter from health, exposure, exhaustion, and carry load.
 */
export function computeFirefighterOperationalCondition(
  ff: Firefighter,
): FirefighterOperationalCondition {
  if (ff.status === 'incapacitated' || ff.health <= 0) return 'incapacitado';
  if (ff.status === 'injured' || ff.health <= 55) return 'ferido';
  if ((ff.smokeExposure ?? 0) >= 28 || ff.heat >= 45) return 'exposto';
  if (ff.exhaustion >= 45 || (ff.carryTurns ?? 0) >= 2) return 'cansado';
  return 'normal';
}

/**
 * Calculates coherent max AP for the next turn taking into account operational condition & perks.
 */
export function computeFirefighterMaxAp(ff: Firefighter): number {
  if (ff.status === 'incapacitated' || ff.health <= 0) return 0;
  const baseHealthyAp = ff.perks?.includes('tactical_ap') ? 5 : 4;
  const cond = computeFirefighterOperationalCondition(ff);

  if (cond === 'ferido') return Math.max(3, baseHealthyAp - 1);
  if (cond === 'exposto' && (ff.heat >= 65 || (ff.smokeExposure ?? 0) >= 55)) {
    return Math.max(3, baseHealthyAp - 1);
  }
  if (cond === 'cansado' && (ff.exhaustion >= 65 || (ff.carryTurns ?? 0) >= 3)) {
    return Math.max(3, baseHealthyAp - 1);
  }
  return baseHealthyAp;
}

/**
 * Short, plain-Portuguese exposure summary for the firefighter HUD panel.
 */
export function getFirefighterExposureSummary(ff: Firefighter): string {
  const parts: string[] = [];
  if (ff.heat >= 65) parts.push('Calor extremo');
  else if (ff.heat >= 35) parts.push('Calor elevado');

  if ((ff.smokeExposure ?? 0) >= 45) parts.push('Fumaça intensa');
  else if ((ff.smokeExposure ?? 0) >= 20) parts.push('Fumaça');

  if (ff.exhaustion >= 65 || (ff.carryTurns ?? 0) >= 2) parts.push('Sobrecarga física');
  else if (ff.exhaustion >= 40) parts.push('Desgaste');

  return parts.length > 0 ? parts.join(' · ') : 'Sem exposição ativa';
}

export function getFirefighterInjurySummary(ff: Firefighter): string {
  if (ff.status === 'incapacitated' || ff.health <= 0) return 'Incapacitado (requer socorro)';
  if (ff.health <= 55 || ff.status === 'injured') return 'Ferimento ativo';
  if (ff.health <= 80) return 'Escoriações leves';
  return 'Sem ferimentos';
}

function nearestSafeZoneDistance(state: TacticalGameState, pos: GridPos): number {
  let best = Infinity;
  for (const s of state.mission.safeZoneTiles) {
    const d = manhattan(pos, s);
    if (d < best) best = d;
  }
  return best;
}

function getAdjacentFireMax(state: TacticalGameState, pos: GridPos): number {
  let maxFire = 0;
  for (const dir of CARDINAL_DIRS) {
    const nx = pos.x + dir.x;
    const ny = pos.y + dir.y;
    if (!inBounds(state, nx, ny)) continue;
    const edge = getEdge(state.edges, pos, { x: nx, y: ny });
    if (!isEdgeVenting(edge)) continue;
    maxFire = Math.max(maxFire, state.tiles[ny][nx].fire);
  }
  return maxFire;
}

function getPassableVictimNeighbors(state: TacticalGameState, pos: GridPos): GridPos[] {
  const result: GridPos[] = [];
  for (const dir of CARDINAL_DIRS) {
    const next: GridPos = { x: pos.x + dir.x, y: pos.y + dir.y };
    if (!inBounds(state, next.x, next.y)) continue;
    const edge = getEdge(state.edges, pos, next);
    if (!isEdgePassableForMovement(edge)) continue;
    if (edge?.kind === 'window') continue; // Civilians don't climb windows autonomously
    const tile = state.tiles[next.y][next.x];
    if (tile.rubble || tile.fire >= 3) continue;
    result.push(next);
  }
  return result;
}

/**
 * Simulates victim clinical exposure, worsening/stabilization, and autonomous behavioral actions
 * during the turn evolution phase. Deterministic via state.rngState.
 */
export function simulateVictimsTurn(
  state: TacticalGameState,
  firefighters: Firefighter[],
  poisInput: PointOfInterest[],
  startSeq: number,
): {
  pois: PointOfInterest[];
  rngState: number;
  events: TurnEvent[];
  nextSeq: number;
} {
  let rng = state.rngState;
  let seq = startSeq;
  const events: TurnEvent[] = [];

  const teamHasIntensiveStabilize = firefighters.some(
    (f) => f.status !== 'incapacitated' && f.perks?.includes('aph_field_stabilize'),
  );

  const pois = poisInput.map((p) => ({ ...p, pos: { ...p.pos } }));

  for (const poi of pois) {
    if (poi.kind !== 'victim' || poi.rescued || poi.lost) continue;

    // Keep position synced if carried
    if (poi.carriedBy) {
      const carrier = firefighters.find((f) => f.id === poi.carriedBy);
      if (carrier) {
        poi.pos = { ...carrier.pos };
      }
    }

    // Ensure escort link is valid (drop escort if firefighter went down)
    if (poi.escortedBy) {
      const escortFf = firefighters.find((f) => f.id === poi.escortedBy);
      if (!escortFf || escortFf.status === 'incapacitated') {
        poi.escortedBy = null;
      }
    }

    const tile = state.tiles[poi.pos.y][poi.pos.x];
    const adjFire = getAdjacentFireMax(state, poi.pos);
    const inSafe = isSafeZoneTile(state, poi.pos);

    // === 1. EXPOSURE & CLINICAL PROGRESSION ===
    const prevCondition = poi.clinicalCondition ?? deriveVictimClinicalCondition(poi);
    let dmg = 0;
    let smokeDelta = 0;
    let heatDelta = 0;

    if (tile.fire >= 2) {
      dmg += tile.fire === 3 ? 42 : 26;
      heatDelta += tile.fire === 3 ? 40 : 26;
    } else if (tile.fire === 1) {
      dmg += 15;
      heatDelta += 18;
    } else if (adjFire >= 2) {
      dmg += adjFire === 3 ? 8 : 4;
      heatDelta += adjFire === 3 ? 20 : 12;
    }

    if (tile.smoke >= 2) {
      dmg += tile.smoke === 3 ? 14 : 8;
      smokeDelta += tile.smoke === 3 ? 24 : 14;
    } else if (tile.smoke === 1) {
      smokeDelta += 7;
      if (!poi.stabilized) dmg += 3;
    }

    if ((tile.gas ?? 0) >= 2) {
      dmg += 10;
      smokeDelta += 18;
    } else if ((tile.gas ?? 0) === 1) {
      smokeDelta += 8;
    }

    // Uncontrolled hemorrhage gradually worsens clinical state
    if (poi.bleeding && !poi.hemorrhageControlled) {
      dmg += 6;
    }

    // Time in hazardous environment compounds deterioration
    const isHazardousTile = tile.fire > 0 || tile.smoke >= 2 || (tile.gas ?? 0) >= 1 || adjFire >= 2;
    if (isHazardousTile) {
      poi.hazardExposureTurns = (poi.hazardExposureTurns ?? 0) + 1;
      if (poi.hazardExposureTurns >= 3 && !poi.stabilized) {
        dmg += 4;
      }
    } else if (inSafe) {
      poi.smokeExposure = Math.max(0, (poi.smokeExposure ?? 0) - 15);
      poi.heatExposure = Math.max(0, (poi.heatExposure ?? 0) - 15);
    }

    // Abandoned in active hazard causes extra stress & worsening
    if (poi.abandonedInHazard && isHazardousTile && !poi.carriedBy && !poi.escortedBy) {
      dmg += 4;
    }

    // Apply APH / stabilization / transport preparation protection
    if (poi.transportPrepared) {
      dmg = Math.floor(dmg * (teamHasIntensiveStabilize ? 0.2 : 0.32));
      smokeDelta = Math.floor(smokeDelta * 0.5);
      heatDelta = Math.floor(heatDelta * 0.5);
    } else if (poi.stabilized) {
      dmg = Math.floor(dmg * (teamHasIntensiveStabilize ? 0.3 : 0.45));
      smokeDelta = Math.floor(smokeDelta * 0.7);
      heatDelta = Math.floor(heatDelta * 0.7);
    }

    poi.smokeExposure = Math.min(100, (poi.smokeExposure ?? 0) + smokeDelta);
    poi.heatExposure = Math.min(100, (poi.heatExposure ?? 0) + heatDelta);

    if (dmg > 0) {
      poi.health = Math.max(0, poi.health - dmg);
    }

    if (poi.health <= 0) {
      poi.lost = true;
      poi.clinicalCondition = 'critico';
      if (poi.carriedBy) {
        const carrier = firefighters.find((f) => f.id === poi.carriedBy);
        if (carrier) {
          carrier.carryingId = null;
          carrier.carryingKind = null;
        }
        poi.carriedBy = null;
      }
      if (poi.escortedBy) {
        const escort = firefighters.find((f) => f.id === poi.escortedBy);
        if (escort) escort.escortingVictimId = null;
        poi.escortedBy = null;
      }
      seq += 1;
      events.push({
        id: `v${state.turn}_${seq}`,
        kind: 'victim_lost',
        pos: { ...poi.pos },
        label: 'Vítima perdida!',
        detail: `${poi.name} não resistiu ao agravamento clínico no ambiente do incêndio.`,
        severity: 'critical',
      });
      continue;
    }

    const nextCondition = deriveVictimClinicalCondition(poi);
    poi.clinicalCondition = nextCondition;

    // Severe worsening incapacitates conscious victims
    if (
      nextCondition === 'critico' &&
      poi.behaviorState !== 'trapped' &&
      poi.behaviorState !== 'incapacitated'
    ) {
      poi.behaviorState = 'incapacitated';
      if (poi.escortedBy) {
        const escort = firefighters.find((f) => f.id === poi.escortedBy);
        if (escort) escort.escortingVictimId = null;
        poi.escortedBy = null;
      }
      if (poi.victimProfile) {
        poi.victimProfile = { ...poi.victimProfile, conscious: false };
      }
    } else if (
      // Rising smoke or adjacent fire can trigger panic in uncalmed cooperative victims
      !poi.calmedByTeam &&
      !poi.escortedBy &&
      !poi.carriedBy &&
      poi.behaviorState === 'cooperative' &&
      (tile.smoke >= 2 || tile.fire >= 1 || adjFire >= 2)
    ) {
      poi.behaviorState = 'panicked';
    }

    // Qualitative clinical worsening event (NEVER artificial numeric %)
    if (dmg > 0 && (poi.revealed || poi.thermalIdentified)) {
      const worsened = prevCondition !== nextCondition;
      const condLabel = VICTIM_CLINICAL_LABEL[nextCondition];
      const causeLabel =
        heatDelta > smokeDelta
          ? 'calor intenso'
          : (tile.gas ?? 0) > tile.smoke
            ? 'exposição a gás'
            : 'exposição à fumaça';
      seq += 1;
      events.push({
        id: `v${state.turn}_${seq}`,
        kind: 'victim_hazard',
        pos: { ...poi.pos },
        label: worsened ? `${poi.name}: ${condLabel}` : `${poi.name}: Agravamento`,
        detail: `${poi.name} sofreu agravamento por ${causeLabel} (condição aparente: ${condLabel}).`,
        severity: nextCondition === 'critico' || nextCondition === 'grave' ? 'critical' : 'warning',
      });
    }

    // === 2. AUTONOMOUS VICTIM BEHAVIOR (only when not carried, escorted, trapped, or incapacitated) ===
    // Victims only start autonomous roaming once revealed OR under direct hazard pressure on turn >= 2,
    // preserving turn-1 deterministic placement & initial scouting reliability!
    const canActAutonomously =
      !poi.carriedBy &&
      !poi.escortedBy &&
      !poi.trappedInRubble &&
      poi.behaviorState !== 'incapacitated' &&
      poi.behaviorState !== 'trapped' &&
      (poi.revealed || isHazardousTile);

    if (!canActAutonomously) continue;

    const nearbyFirefighter = firefighters.find(
      (f) => f.status !== 'incapacitated' && manhattan(f.pos, poi.pos) <= 1,
    );

    // Presence of an adjacent firefighter calms a disoriented victim slightly or keeps cooperative victims waiting
    if (poi.behaviorState === 'cooperative') {
      if (nearbyFirefighter) continue; // Waits calmly to be escorted
      // If standing directly in fire/heavy smoke with no rescuer, step to safer adjacent tile
      if (tile.fire > 0 || tile.smoke >= 2) {
        const neighbors = getPassableVictimNeighbors(state, poi.pos);
        if (neighbors.length > 0) {
          neighbors.sort((a, b) => {
            const ta = state.tiles[a.y][a.x];
            const tb = state.tiles[b.y][b.x];
            const scoreA = ta.fire * 10 + ta.smoke * 3 + nearestSafeZoneDistance(state, a);
            const scoreB = tb.fire * 10 + tb.smoke * 3 + nearestSafeZoneDistance(state, b);
            return scoreA - scoreB;
          });
          const dest = neighbors[0];
          const dt = state.tiles[dest.y][dest.x];
          if (dt.fire < tile.fire || dt.smoke < tile.smoke) {
            poi.pos = { ...dest };
            if (poi.revealed) {
              seq += 1;
              events.push({
                id: `vm${state.turn}_${seq}`,
                kind: 'victim_moved',
                pos: { ...dest },
                label: `${poi.name} recuou`,
                detail: `${poi.name} buscou abrigo em uma célula com menos fumaça/calor.`,
                severity: 'info',
              });
            }
          }
        }
      }
      continue;
    }

    if (poi.behaviorState === 'injured_limited') {
      // Reduced mobility: only drags away from active flames on own tile, otherwise waits for help
      if (tile.fire > 0) {
        const neighbors = getPassableVictimNeighbors(state, poi.pos).filter(
          (n) => state.tiles[n.y][n.x].fire === 0,
        );
        if (neighbors.length > 0) {
          poi.pos = { ...neighbors[0] };
          if (poi.revealed) {
            seq += 1;
            events.push({
              id: `vm${state.turn}_${seq}`,
              kind: 'victim_moved',
              pos: { ...poi.pos },
              label: `${poi.name} arrastou-se`,
              detail: `${poi.name} afastou-se com dificuldade das chamas e precisa de apoio para caminhar.`,
              severity: 'warning',
            });
          }
        }
      }
      continue;
    }

    if (poi.behaviorState === 'panicked') {
      // Panicked victims react erratically and may move into an UNSAFE direction (deeper smoke, away from exit, or toward fire)
      const neighbors = getPassableVictimNeighbors(state, poi.pos);
      if (neighbors.length > 0 && (isHazardousTile || poi.revealed)) {
        const roll = nextRand(rng);
        rng = roll.nextSeed;
        const shouldBolt = isHazardousTile || roll.value < 0.75;
        if (shouldBolt) {
          const curDist = nearestSafeZoneDistance(state, poi.pos);
          // Prefer unsafe tiles (higher smoke/fire or farther from Safe Zone)
          const unsafeCandidates = neighbors.filter((n) => {
            const nt = state.tiles[n.y][n.x];
            return (
              nt.smoke > tile.smoke ||
              nt.fire > 0 ||
              (nt.gas ?? 0) > 0 ||
              nearestSafeZoneDistance(state, n) > curDist
            );
          });
          const pool = unsafeCandidates.length > 0 ? unsafeCandidates : neighbors;
          const pick = nextRand(rng);
          rng = pick.nextSeed;
          const dest = pool[Math.floor(pick.value * pool.length)];
          poi.pos = { ...dest };
          if (poi.revealed) {
            seq += 1;
            events.push({
              id: `vm${state.turn}_${seq}`,
              kind: 'victim_moved',
              pos: { ...dest },
              label: `${poi.name}: Pânico!`,
              detail: `${poi.name} entrou em pânico e deslocou-se para uma direção insegura!`,
              severity: 'warning',
            });
          }
        }
      }
      continue;
    }

    if (poi.behaviorState === 'disoriented') {
      // Disoriented victims wander without reliably finding the closest exit
      const neighbors = getPassableVictimNeighbors(state, poi.pos).filter(
        (n) => state.tiles[n.y][n.x].fire === 0,
      );
      if (neighbors.length > 0 && (poi.revealed || tile.smoke >= 1)) {
        const curDist = nearestSafeZoneDistance(state, poi.pos);
        // Non-optimal choices: tiles that don't reduce distance to safe zone (or sideways)
        const nonOptimal = neighbors.filter((n) => nearestSafeZoneDistance(state, n) >= curDist);
        const pool = nonOptimal.length > 0 ? nonOptimal : neighbors;
        const pick = nextRand(rng);
        rng = pick.nextSeed;
        const dest = pool[Math.floor(pick.value * pool.length)];
        poi.pos = { ...dest };
        if (poi.revealed) {
          seq += 1;
          events.push({
            id: `vm${state.turn}_${seq}`,
            kind: 'victim_moved',
            pos: { ...dest },
            label: `${poi.name} desorientada`,
            detail: `${poi.name} não conseguiu identificar a saída mais próxima e vagou pelo ambiente.`,
            severity: 'info',
          });
        }
      }
      continue;
    }

    if (poi.behaviorState === 'seeking_exit') {
      // Actively seeks Safe Zone avoiding active flames
      const neighbors = getPassableVictimNeighbors(state, poi.pos).filter(
        (n) => state.tiles[n.y][n.x].fire <= 1,
      );
      if (neighbors.length > 0) {
        const curDist = nearestSafeZoneDistance(state, poi.pos);
        neighbors.sort((a, b) => {
          const ta = state.tiles[a.y][a.x];
          const tb = state.tiles[b.y][b.x];
          const scoreA = nearestSafeZoneDistance(state, a) * 4 + ta.fire * 8 + ta.smoke * 2;
          const scoreB = nearestSafeZoneDistance(state, b) * 4 + tb.fire * 8 + tb.smoke * 2;
          return scoreA - scoreB;
        });
        const dest = neighbors[0];
        if (nearestSafeZoneDistance(state, dest) < curDist || isSafeZoneTile(state, dest)) {
          poi.pos = { ...dest };
          if (isSafeZoneTile(state, dest)) {
            poi.rescued = true;
            poi.referredForCare =
              deriveVictimClinicalCondition(poi) !== 'estavel' ||
              Boolean(poi.wounded) ||
              Boolean(poi.bleeding) ||
              (poi.smokeExposure ?? 0) >= 20;
            seq += 1;
            events.push({
              id: `vs${state.turn}_${seq}`,
              kind: 'victim_self_rescued',
              pos: { ...dest },
              label: `${poi.name} alcançou saída!`,
              detail: `${poi.name} chegou por conta própria à Zona Segura / Ponto de Triagem.`,
              severity: 'info',
            });
          } else if (poi.revealed) {
            seq += 1;
            events.push({
              id: `vm${state.turn}_${seq}`,
              kind: 'victim_moved',
              pos: { ...dest },
              label: `${poi.name} busca saída`,
              detail: `${poi.name} avançou em direção à saída mais próxima.`,
              severity: 'info',
            });
          }
        }
      }
    }
  }

  return { pois, rngState: rng, events, nextSeq: seq };
}
