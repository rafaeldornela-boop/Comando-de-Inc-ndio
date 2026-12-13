import { applyRosterToMissionFirefighters, CampaignState } from './campaign';
import { createEmptyActionMetrics } from './classes';
import { buildPostOperationCommandEvaluation } from './command';
import { simulateFireAndSmokeTurn } from './fire';
import { simulateHazardsTurn } from './hazards';
import {
  computeFirefighterOperationalCondition,
  hydrateMissionPois,
} from './humanFactors';
import { MISSION_RESIDENCIA_ALMEIDA, MissionBlueprint } from './missions';
import {
  advanceOperationsTurn,
  applyPreparationPlanToFirefighters,
  buildTraceabilityReport,
  createInitialOperationsState,
} from './operations';
import {
  ActionMode,
  CommandGrade,
  GamePhase,
  GridPos,
  HumanConsequencesReport,
  IndividualXpEntry,
  MissionOutcome,
  MissionPreparationPlan,
  OutcomeClassification,
  TacticalGameState,
} from './types';
import { appendReplayFrame, buildReplayMapMeta, captureReplayFrame } from './replay';
import { createInitialWindForMission, FOAM_CONFIG } from './tacticalDepth';
import { recomputeVisibility } from './visibility';
import { createInitialWaterSystem, simulateWaterSystemTurn, WATER_CONFIG } from './water';

export function countActiveFires(state: TacticalGameState): number {
  let count = 0;
  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) {
      if (state.tiles[y][x].fire > 0) count += 1;
    }
  }
  return count;
}

export function countActiveEmbers(state: TacticalGameState): number {
  let count = 0;
  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) {
      if (state.tiles[y][x].ember) count += 1;
    }
  }
  return count;
}

export function countActiveGas(state: TacticalGameState): number {
  let count = 0;
  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) {
      if ((state.tiles[y][x].gas ?? 0) > 0) count += 1;
    }
  }
  return count;
}

export function getVictimStats(state: TacticalGameState): {
  total: number;
  rescued: number;
  lost: number;
  remaining: number;
} {
  const victims = state.pois.filter((p) => p.kind === 'victim');
  const rescued = victims.filter((v) => v.rescued).length;
  const lost = victims.filter((v) => v.lost).length;
  return {
    total: victims.length,
    rescued,
    lost,
    remaining: victims.length - rescued - lost,
  };
}

export function createInitialMissionState(
  blueprint: MissionBlueprint = MISSION_RESIDENCIA_ALMEIDA,
  initialPhase: GamePhase = 'title',
  campaign?: CampaignState,
  preparationPlan?: MissionPreparationPlan,
): TacticalGameState {
  const tiles = blueprint.createTiles();
  const rawFirefighters = blueprint.createFirefighters();
  const hydrated =
    campaign && preparationPlan
      ? applyPreparationPlanToFirefighters(rawFirefighters, campaign, preparationPlan, tiles)
      : campaign
        ? applyRosterToMissionFirefighters(rawFirefighters, campaign)
        : rawFirefighters;
  const firefighters = hydrated.map((ff) => ({
    ...ff,
    smokeExposure: ff.smokeExposure ?? 0,
    carryTurns: ff.carryTurns ?? 0,
    escortingVictimId: ff.escortingVictimId ?? null,
    operationalCondition: computeFirefighterOperationalCondition(ff),
    actionMetrics: ff.actionMetrics ? { ...ff.actionMetrics } : createEmptyActionMetrics(),
  }));

  const abtWaterLiters =
    blueprint.config.truckWaterCapacityLiters ?? WATER_CONFIG.truckInitialWaterLiters;
  const hasLockerPlus = Boolean(
    campaign?.stationUpgrades?.includes('abt_locker_plus') ||
      preparationPlan?.purchaseAbtLockerPlus,
  );
  const foamCapacity = hasLockerPlus
    ? FOAM_CONFIG.expandedTankLiters
    : FOAM_CONFIG.defaultTankLiters;
  const waterSystem = createInitialWaterSystem(
    blueprint.config.hydrants ?? [],
    blueprint.config.truckInitialPos ?? WATER_CONFIG.defaultTruckPos,
    abtWaterLiters,
    foamCapacity,
  );
  const operations = createInitialOperationsState(
    blueprint.config,
    firefighters,
    waterSystem.truckWaterLiters,
    waterSystem.truckFlowRateLpm,
    preparationPlan,
  );

  const base: TacticalGameState = {
    phase: initialPhase,
    mission: blueprint.config,
    turn: 1,
    rngState: blueprint.config.seed,
    width: blueprint.config.width,
    height: blueprint.config.height,
    tiles,
    edges: blueprint.createEdges(),
    firefighters,
    pois: hydrateMissionPois(blueprint.createPois()),
    selectedFirefighterId: firefighters[0]?.id ?? 'ff_1',
    activeMode: 'move',
    inspectedTile: null,
    structuralIntegrity: blueprint.config.maxStructuralIntegrity,
    maxStructuralIntegrity: blueprint.config.maxStructuralIntegrity,
    reinforcementCalled: false,
    neighborDamaged: false,
    hazardsIsolated: 0,
    surprisesDiscovered: [],
    fieldAlert: null,
    hardcoreMode: campaign?.hardcoreMode ?? false,
    waterSystem,
    wind: createInitialWindForMission(blueprint.config),
    operations,
    lastTurnEvents: [],
    actionLog: [
      `[${blueprint.config.occurrenceCode ?? 'OC'}] ${blueprint.config.title}: guarnição posicionada junto à viatura ABT (${abtWaterLiters} L de água).`,
      blueprint.config.uncertaintyHint ?? 'Explore com cautela — informações do despacho são preliminares.',
    ],
    outcome: null,
  };

  const visibleBase = recomputeVisibility(base);
  const initialFrame = captureReplayFrame(visibleBase, 'Turno 01 · Chegada');
  return {
    ...visibleBase,
    replayFrames: [initialFrame],
  };
}

export function selectFirefighter(state: TacticalGameState, ffId: string): TacticalGameState {
  const exists = state.firefighters.find((f) => f.id === ffId);
  if (!exists) return state;
  return {
    ...state,
    selectedFirefighterId: ffId,
    activeMode: 'move',
  };
}

export function setActionMode(state: TacticalGameState, mode: ActionMode): TacticalGameState {
  return {
    ...state,
    activeMode: mode,
  };
}

export function setInspectedTile(state: TacticalGameState, pos: GridPos | null): TacticalGameState {
  return {
    ...state,
    inspectedTile: pos,
  };
}

export function dismissFieldAlert(state: TacticalGameState): TacticalGameState {
  return {
    ...state,
    fieldAlert: null,
  };
}

export function buildOutcomeSnapshot(
  state: TacticalGameState,
  result: 'victory' | 'defeat',
  reason: string,
): MissionOutcome {
  const victimStats = getVictimStats(state);
  const activeFires = countActiveFires(state);
  const operational = state.firefighters.filter((f) => f.status === 'operational').length;
  const injured = state.firefighters.filter((f) => f.status === 'injured').length;
  const down = state.firefighters.filter((f) => f.status === 'incapacitated').length;
  const integrityPct = Math.round((state.structuralIntegrity / state.maxStructuralIntegrity) * 100);
  const neighborDamaged = Boolean(state.neighborDamaged);
  const hazardsIsolated = state.hazardsIsolated ?? 0;

  // Multi-factor Tactical Command Score (0–100)
  let score = 0;
  if (result === 'victory') {
    score = 55;
    score += Math.round((victimStats.rescued / Math.max(1, victimStats.total)) * 20);
    score += Math.round(integrityPct * 0.15);
    score += Math.min(10, hazardsIsolated * 5);
    if (state.turn <= 8) score += 8;
    else if (state.turn <= 12) score += 4;
    if (injured > 0) score -= injured * 6;
    if (down > 0) score -= down * 15;
    if (neighborDamaged) score -= 18;
    score = Math.max(40, Math.min(100, score));
  } else {
    score = Math.round((victimStats.rescued / Math.max(1, victimStats.total)) * 35);
    score += Math.min(10, hazardsIsolated * 4);
    score = Math.max(5, Math.min(54, score));
  }

  let grade: CommandGrade;
  let classification: OutcomeClassification;
  if (result === 'defeat') {
    if (victimStats.rescued > 0 && victimStats.rescued >= victimStats.total - 1 && down === 0) {
      grade = 'C';
      classification = 'Sucesso Parcial';
    } else {
      grade = 'F';
      classification = 'Falha Operacional';
    }
  } else if (score >= 90 && !neighborDamaged && down === 0) {
    grade = 'S';
    classification = 'Sucesso Exemplar';
  } else if (score >= 78 && !neighborDamaged) {
    grade = 'A';
    classification = 'Operação Concluída';
  } else if (score >= 62) {
    grade = 'B';
    classification = 'Operação Concluída';
  } else {
    grade = 'C';
    classification = 'Sucesso Parcial';
  }

  const decisionsSummary: string[] = [];
  if (victimStats.rescued === victimStats.total) {
    decisionsSummary.push(`Evacuação total: ${victimStats.rescued}/${victimStats.total} vítimas salvas.`);
  } else {
    decisionsSummary.push(`Evacuação incompleta: ${victimStats.rescued}/${victimStats.total} salvas (${victimStats.lost} perdida(s)).`);
  }
  if (hazardsIsolated > 0) {
    decisionsSummary.push(`${hazardsIsolated} risco(s) crítico(s) de gás, energia ou inflamáveis isolado(s).`);
  }
  if (state.mission.hasNeighborExposure) {
    decisionsSummary.push(
      neighborDamaged
        ? 'Propagação atingiu o imóvel vizinho na divisa leste.'
        : 'Imóvel vizinho preservado sem propagação lateral.',
    );
  }
  if (down > 0) {
    decisionsSummary.push(`${down} bombeiro(s) incapacitado(s) durante a ocorrência.`);
  } else if (injured > 0) {
    decisionsSummary.push(`${injured} bombeiro(s) retornam ao Quartel feridos para recuperação.`);
  } else {
    decisionsSummary.push('Toda a guarnição manteve integridade operacional.');
  }
  const victims = state.pois.filter((p) => p.kind === 'victim');
  const victimsStabilized = victims.filter((v) => v.stabilized || v.triageEvaluated).length;
  const victimsReferredForCare = victims.filter((v) => v.rescued && v.referredForCare).length;
  const victimsAbandonedInHazard = victims.filter((v) => v.abandonedInHazard && !v.rescued).length;
  const firefightersSidelined = state.firefighters.filter(
    (f) => f.status === 'incapacitated' || f.status === 'injured' || f.health <= 55,
  ).length;
  const humanReport: HumanConsequencesReport = {
    victimsRescued: victimStats.rescued,
    victimsStabilized,
    victimsReferredForCare,
    victimsLost: victimStats.lost,
    victimsAbandonedInHazard,
    firefightersInjured: injured,
    firefightersSidelined,
    firefightersNeedTreatment: firefightersSidelined,
  };

  if (victimsStabilized > 0 || victimsReferredForCare > 0) {
    decisionsSummary.push(
      `APH e triagem: ${victimsStabilized} vítima(s) avaliada(s)/estabilizada(s), ${victimsReferredForCare} encaminhada(s) para atendimento médico.`,
    );
  }
  if (victimsAbandonedInHazard > 0) {
    decisionsSummary.push(
      `Alerta humanitário: ${victimsAbandonedInHazard} vítima(s) deixada(s) em área de risco durante a operação.`,
    );
  }
  const wt = state.waterSystem.telemetry;
  if (wt.totalWaterUsedLiters > 0 || wt.hoseLinesEstablished > 0) {
    const origins = wt.sourcesUsed.length > 0 ? wt.sourcesUsed.join(', ') : 'Viatura ABT-04';
    decisionsSummary.push(
      `Logística hídrica: ${wt.totalWaterUsedLiters} L empregados (${origins}), ${wt.hoseLinesEstablished} linha(s) armada(s)${wt.refillsCount > 0 ? `, ${wt.refillsCount} reabastecimento(s)` : ''}.`,
    );
  }

  const xpEarnedPerFirefighter =
    result === 'victory'
      ? grade === 'S'
        ? 95
        : grade === 'A'
          ? 75
          : 60
      : Math.max(25, victimStats.rescued * 25);

  const baseObjectiveXp =
    result === 'victory'
      ? 35 + (grade === 'S' ? 25 : grade === 'A' ? 15 : 5)
      : 15 + victimStats.rescued * 8;

  const individualXp: Record<string, IndividualXpEntry> = {};
  for (const ff of state.firefighters) {
    const m = ff.actionMetrics ?? createEmptyActionMetrics();
    const actionXp =
      m.firesReduced * 12 +
      m.embersCleared * 8 +
      m.containmentPlaced * 10 +
      m.victimsLocated * 15 +
      m.victimsStabilized * 15 +
      m.victimsRescued * 28 +
      m.hazardsIsolated * 18 +
      m.accessesBreached * 10 +
      m.rubbleCleared * 12 +
      m.thermalScans * 8;

    const highlights: string[] = [];
    if (m.firesReduced > 0) highlights.push(`${m.firesReduced} foco(s) combatido(s)`);
    if (m.embersCleared > 0) highlights.push(`${m.embersCleared} rescaldo(s)`);
    if (m.containmentPlaced > 0) highlights.push(`${m.containmentPlaced} contenção(ões)`);
    if (m.victimsLocated > 0) highlights.push(`${m.victimsLocated} vítima(s) localizada(s)`);
    if (m.victimsStabilized > 0) highlights.push(`${m.victimsStabilized} atendimento(s) APH`);
    if (m.victimsRescued > 0) highlights.push(`${m.victimsRescued} resgate(s)`);
    if (m.hazardsIsolated > 0) highlights.push(`${m.hazardsIsolated} risco(s) isolado(s)`);
    if (m.accessesBreached > 0) highlights.push(`${m.accessesBreached} acesso(s) aberto(s)`);
    if (m.rubbleCleared > 0) highlights.push(`${m.rubbleCleared} escombro(s) removido(s)`);
    if (m.thermalScans > 0) highlights.push(`${m.thermalScans} varredura(s) térmica(s)`);
    if (highlights.length === 0) highlights.push('Apoio tático e cobertura');

    const totalXp = Math.max(20, Math.min(180, baseObjectiveXp + actionXp));
    individualXp[ff.id] = {
      firefighterId: ff.id,
      name: ff.name,
      callsign: ff.callsign,
      totalXp,
      highlights,
      victimsRescued: m.victimsRescued,
    };
  }

  const finalLabel =
    result === 'victory'
      ? `Turno ${String(state.turn).padStart(2, '0')} · Vitória`
      : `Turno ${String(state.turn).padStart(2, '0')} · Encerramento`;
  const finalFrame = captureReplayFrame(state, finalLabel);
  const existingFrames = state.replayFrames ?? [];
  const lastFrame = existingFrames[existingFrames.length - 1];
  const shouldReplaceFinal =
    lastFrame &&
    lastFrame.turn === finalFrame.turn &&
    lastFrame.activeFires === finalFrame.activeFires &&
    lastFrame.victimsRescued === finalFrame.victimsRescued &&
    lastFrame.victimsLost === finalFrame.victimsLost &&
    lastFrame.structuralIntegrityPct === finalFrame.structuralIntegrityPct;
  const replayFrames = shouldReplaceFinal
    ? [...existingFrames.slice(0, -1), finalFrame]
    : appendReplayFrame(existingFrames, finalFrame);

  return {
    result,
    reason,
    grade,
    classification,
    score,
    turnsTaken: state.turn,
    victimsRescued: victimStats.rescued,
    victimsTotal: victimStats.total,
    victimsLost: victimStats.lost,
    structuralIntegrityPct: integrityPct,
    activeFiresRemaining: activeFires,
    firefightersOperational: operational + injured,
    firefightersInjured: injured,
    firefightersDown: down,
    firefightersTotal: state.firefighters.length,
    neighborDamaged,
    hazardsIsolated,
    xpEarnedPerFirefighter,
    individualXp,
    waterReport: {
      ...state.waterSystem.telemetry,
      sourcesUsed: [...state.waterSystem.telemetry.sourcesUsed],
    },
    humanReport,
    traceabilityReport: buildTraceabilityReport(state),
    commandEvaluation: buildPostOperationCommandEvaluation(state, result, reason),
    decisionsSummary,
    replayFrames,
    replayMapMeta: buildReplayMapMeta(state),
  };
}

/**
 * Evaluates Victory & Defeat conditions.
 */
export function evaluateMissionOutcome(state: TacticalGameState): TacticalGameState {
  if (state.phase === 'victory' || state.phase === 'defeat') return state;

  const victims = getVictimStats(state);
  const operationalFfs = state.firefighters.filter((f) => f.status !== 'incapacitated').length;

  if (state.structuralIntegrity <= 0) {
    return {
      ...state,
      phase: 'defeat',
      outcome: buildOutcomeSnapshot(
        state,
        'defeat',
        'A estrutura colapsou sob o calor extremo e danos acumulados do incêndio.',
      ),
    };
  }

  if (victims.lost > 0) {
    return {
      ...state,
      phase: 'defeat',
      outcome: buildOutcomeSnapshot(
        state,
        'defeat',
        'Uma das vítimas não resistiu às chamas, fumaça ou gás antes de ser evacuada.',
      ),
    };
  }

  if (operationalFfs === 0) {
    return {
      ...state,
      phase: 'defeat',
      outcome: buildOutcomeSnapshot(
        state,
        'defeat',
        'Toda a guarnição ficou incapacitada durante a operação.',
      ),
    };
  }

  const activeFires = countActiveFires(state);
  if (victims.rescued >= victims.total && activeFires === 0) {
    return {
      ...state,
      phase: 'victory',
      outcome: buildOutcomeSnapshot(
        state,
        'victory',
        'Todas as vítimas foram resgatadas com segurança e o incêndio foi totalmente extinto!',
      ),
    };
  }

  return state;
}

/**
 * Ends the player planning phase, advances fire/smoke/gas/electrical/structure & hazards,
 * increments turn counter, refreshes AP, and checks win/loss conditions.
 */
export function endPlayerTurn(state: TacticalGameState): TacticalGameState {
  if (state.phase !== 'playing') return state;

  // 1. Environmental evolution: embers/cooling, fire, ventilation, gas, electrical sparks, structure & smoke
  const fireStep = simulateFireAndSmokeTurn(state);
  // 2. Human consequences on the freshly updated environment + immediate collapse/blast impacts
  // Pass pre-fire tiles so 1-turn cooled/protected protection applies to radiant heat on this turn
  const hazardStep = simulateHazardsTurn(fireStep.state, fireStep.events, state.tiles);
  // 3. Water supply, hydrant auto-refills & hose line integrity against updated fire/rubble/edges
  const waterStep = simulateWaterSystemTurn(hazardStep.state);

  const allEvents = [...fireStep.events, ...hazardStep.events, ...waterStep.events];
  const eventSummaries = allEvents.slice(0, 5).map((e) => `${e.label} ${e.detail}`);

  let next: TacticalGameState = {
    ...waterStep.state,
    turn: state.turn + 1,
    activeMode: 'move',
    lastTurnEvents: allEvents,
    actionLog: [
      `— Turno ${state.turn + 1} iniciado (${allEvents.length} evento(s) ambiental(is)) —`,
      ...eventSummaries,
      ...state.actionLog,
    ].slice(0, 18),
  };

  const currentFf = next.firefighters.find((f) => f.id === next.selectedFirefighterId);
  if (!currentFf || currentFf.status === 'incapacitated') {
    const firstOp = next.firefighters.find((f) => f.status !== 'incapacitated');
    if (firstOp) next.selectedFirefighterId = firstOp.id;
  }

  // 4. External supports, radio updates & scenario change traceability (strictly ONCE per turn)
  next = advanceOperationsTurn(next, allEvents);
  // 5. Recompute visibility & progressive reconnaissance against updated smoke/walls/doors
  next = recomputeVisibility(next);
  // 6. Record tactical replay frame for the new turn
  const turnFrame = captureReplayFrame(next, undefined, allEvents);
  next = {
    ...next,
    replayFrames: appendReplayFrame(state.replayFrames, turnFrame),
  };
  // 7. Evaluate mission win/loss outcome
  next = evaluateMissionOutcome(next);
  return next;
}
