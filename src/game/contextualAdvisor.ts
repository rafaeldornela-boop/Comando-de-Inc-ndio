import {
  findBestHoseReconnectSource,
  getBreachCost,
  getHoseRange,
  getIsolateRange,
  getSelectedFirefighter,
  getValidTargetsForMode,
  hasEquipment,
} from './actions';
import {
  computeFirefighterOperationalCondition,
  getScbaStatusLevel,
  getVictimMobilityMode,
  isScbaActive,
} from './humanFactors';
import {
  CARDINAL_DIRS,
  getEdge,
  inBounds,
  isResupplyTile,
  manhattan,
} from './map';
import { ActionMode, Firefighter, GridPos, TacticalGameState } from './types';
import { FOAM_CONFIG } from './tacticalDepth';
import {
  canHydrantSupplyTruck,
  getFirefighterHoseLine,
  validateHoseWaterDelivery,
  WATER_CONFIG,
} from './water';

export type SituationalSeverity = 'info' | 'action' | 'warning' | 'critical';

export interface SituationalPrompt {
  id: string;
  severity: SituationalSeverity;
  title: string;
  detail: string;
  recommendedMode?: ActionMode;
  actionLabel?: string;
  quickAction?:
    | 'resupply'
    | 'refill_truck'
    | 'reconnect_hose'
    | 'toggle_scba'
    | 'end_turn'
    | 'select_next_ff';
}

export interface ActionAvailability {
  mode: ActionMode;
  label: string;
  shortDescription: string;
  keyHint: string;
  apCost: number;
  costLabel: string;
  disabled: boolean;
  disabledReason: string | null;
  visible: boolean;
  /** True when the current surroundings make this action immediately relevant */
  contextRelevant: boolean;
  /** Number of currently valid targets on the map for this action */
  validTargetCount: number;
  category: 'movimento' | 'combate' | 'resgate' | 'intervencao' | 'equipe';
}

export interface PendingConfirmation {
  id: string;
  title: string;
  message: string;
  consequence: string;
  confirmLabel: string;
  severity: 'warning' | 'danger';
  allowSuppressForMission?: boolean;
}

/**
 * Checks whether a firefighter is standing on or adjacent to an active fire/dense smoke hazard,
 * used to warn before dropping an escorted/carried victim in danger.
 */
export function isHazardousDropTile(state: TacticalGameState, pos: GridPos): boolean {
  const tile = state.tiles[pos.y]?.[pos.x];
  if (!tile) return false;
  return tile.fire > 0 || tile.smoke >= 2 || (tile.gas ?? 0) >= 1 || Boolean(tile.electrified);
}

/**
 * Inspects the live tactical state around the selected firefighter and returns concise,
 * prioritized self-teaching guidance ("interface que ensina sozinha").
 */
export function buildSituationalPrompts(state: TacticalGameState): SituationalPrompt[] {
  const ff = getSelectedFirefighter(state) ?? state.firefighters[0];
  if (!ff) return [];

  const prompts: SituationalPrompt[] = [];
  const tile = state.tiles[ff.pos.y]?.[ff.pos.x];
  const activeHoseLine = getFirefighterHoseLine(state, ff.id);
  const hasHose = hasEquipment(ff, 'hose');
  const scba = ff.equipment.find((e) => e.kind === 'scba');
  const scbaLevel = getScbaStatusLevel(ff);

  // 1. Incapacitated firefighter
  if (ff.status === 'incapacitated') {
    prompts.push({
      id: 'ff_incapacitated',
      severity: 'critical',
      title: `${ff.name} está incapacitado(a)`,
      detail: 'Aproxime um colega (idealmente APH) e aplique APH [F] para reanimar, ou selecione outro bombeiro.',
      quickAction: 'select_next_ff',
      actionLabel: 'Próximo bombeiro',
    });
    return prompts;
  }

  // 2. Out of AP this turn
  if (ff.ap <= 0) {
    const anotherReady = state.firefighters.find(
      (u) => u.id !== ff.id && u.status !== 'incapacitated' && u.ap > 0,
    );
    prompts.push({
      id: 'no_ap',
      severity: 'info',
      title: `${ff.name} sem PA neste turno`,
      detail: anotherReady
        ? `Ações concluídas para esta unidade. Alterne para ${anotherReady.name} ou encerre o turno.`
        : 'Toda a guarnição agiu neste turno. Encerre o turno [Espaço] para avançar a simulação.',
      quickAction: anotherReady ? 'select_next_ff' : 'end_turn',
      actionLabel: anotherReady ? `Comandar ${anotherReady.name.split(' ')[1]}` : 'Encerrar Turno',
    });
  }

  // 3. No SCBA / depleted SCBA inside smoke or gas
  if (tile && (tile.smoke >= 1 || (tile.gas ?? 0) >= 1)) {
    if (scba && !isScbaActive(ff)) {
      prompts.push({
        id: 'scba_off_in_smoke',
        severity: 'critical',
        title: 'Risco respiratório: EPR desativado em fumaça',
        detail: 'Ative o EPR agora para evitar exposição direta à fumaça e perda de capacidade operacional.',
        quickAction: 'toggle_scba',
        actionLabel: 'Ativar EPR',
      });
    } else if (scbaLevel === 'esgotado' || scbaLevel === 'critico') {
      prompts.push({
        id: 'scba_low_in_smoke',
        severity: 'warning',
        title: scbaLevel === 'esgotado' ? 'EPR esgotado em ambiente tóxico' : 'Reserva de ar do EPR crítica',
        detail: 'Recue até a Zona Segura / ABT e use ABT Reabast. [U] para recarregar o cilindro.',
        recommendedMode: 'move',
        actionLabel: 'Recuar [Q]',
      });
    }
  }

  // 4. Hose carried but no supply / broken line
  if (hasHose && ff.ap >= 1) {
    const delivery = validateHoseWaterDelivery(
      state,
      ff.id,
      WATER_CONFIG.hoseAttackWaterLiters,
      WATER_CONFIG.hoseAttackFlowDemandLpm,
    );
    if (!delivery.ok) {
      const hasFireNear = state.tiles.some((row) =>
        row.some(
          (t) =>
            (t.fire > 0 || t.ember) &&
            manhattan(ff.pos, { x: t.x, y: t.y }) <= getHoseRange(ff),
        ),
      );
      if (hasFireNear || (activeHoseLine && activeHoseLine.status !== 'connected') || state.waterSystem.truckWaterLiters === 0) {
        const bestSource = findBestHoseReconnectSource(state, ff.id);
        const canQuickReconnect =
          Boolean(bestSource) &&
          (!activeHoseLine || activeHoseLine.status === 'disconnected' || activeHoseLine.status === 'damaged');
        prompts.push({
          id: 'hose_no_water',
          severity:
            state.waterSystem.truckWaterLiters === 0 || (activeHoseLine && activeHoseLine.status !== 'connected')
              ? 'warning'
              : 'action',
          title:
            activeHoseLine && activeHoseLine.status !== 'connected'
              ? 'Linha de mangueira interrompida'
              : 'Mangueira indisponível para disparo',
          detail: canQuickReconnect
            ? `${delivery.reason} Clique em Reconectar (1 PA) para acoplar novamente a ${bestSource!.label}.`
            : `${delivery.reason} Extintores continuam funcionando sem água.`,
          recommendedMode: canQuickReconnect ? undefined : 'hose_line',
          quickAction: canQuickReconnect ? 'reconnect_hose' : undefined,
          actionLabel: canQuickReconnect ? 'Reconectar (1 PA)' : 'Linha [H]',
        });
      }
    }
  }

  // 5. Adjacent revealed victim -> contextual rescue/APH instructions
  const nearbyVictim = state.pois.find(
    (p) =>
      p.kind === 'victim' &&
      p.revealed &&
      !p.rescued &&
      !p.lost &&
      !p.carriedBy &&
      manhattan(ff.pos, p.pos) <= 1,
  );
  if (nearbyVictim && ff.ap >= 1) {
    const mobility = getVictimMobilityMode(nearbyVictim);
    if (mobility === 'trapped') {
      prompts.push({
        id: 'victim_trapped',
        severity: 'action',
        title: `${nearbyVictim.name} está presa em escombros`,
        detail: 'Desencarcere primeiro com Arrombar [B] antes de conduzir ou transportar.',
        recommendedMode: 'breach',
        actionLabel: 'Desencarcerar [B]',
      });
    } else if (!nearbyVictim.triageEvaluated || !nearbyVictim.stabilized) {
      prompts.push({
        id: 'victim_needs_aph',
        severity: 'action',
        title: `Vítima próxima: ${nearbyVictim.name}`,
        detail:
          mobility === 'must_carry'
            ? 'Incapacitada — faça Triagem/APH [F] para estabilizar ou use Evacuar [C] para carregar.'
            : 'Pode caminhar — faça Triagem/APH [F] ou use Evacuar [C] para conduzir a pé até a Zona Segura.',
        recommendedMode: 'first_aid',
        actionLabel: 'APH [F]',
      });
    } else if (!ff.carryingId && !ff.escortingVictimId) {
      prompts.push({
        id: 'victim_ready_evac',
        severity: 'action',
        title: `${nearbyVictim.name} pronta para retirada`,
        detail:
          mobility === 'must_carry'
            ? 'Use Evacuar [C] para carregar até a Zona Segura / Triagem APH.'
            : 'Use Evacuar [C] para conduzir a pé sem lentidão de carga até a Zona Segura.',
        recommendedMode: 'carry',
        actionLabel: mobility === 'must_carry' ? 'Carregar [C]' : 'Conduzir [C]',
      });
    }
  }

  // 6. Carrying or escorting a victim -> guide to safe zone
  if ((ff.carryingId || ff.escortingVictimId) && ff.ap >= 1) {
    prompts.push({
      id: 'deliver_victim',
      severity: 'action',
      title: ff.carryingId ? 'Transportando vítima' : 'Conduzindo vítima a pé',
      detail: 'Desloque-se até a Zona Segura / Triagem APH (faixa esquerda) para concluir o resgate com segurança.',
      recommendedMode: 'move',
      actionLabel: 'Mover [Q]',
    });
  }

  // 7. Adjacent hydrant -> prompt connection or truck refill
  const nearbyHydrant = state.waterSystem.hydrants.find(
    (h) => h.operational && manhattan(ff.pos, h.pos) <= 1,
  );
  if (nearbyHydrant && ff.ap >= 1) {
    if (!nearbyHydrant.connected) {
      prompts.push({
        id: 'hydrant_connect',
        severity: 'action',
        title: `${nearbyHydrant.name} ao alcance`,
        detail: 'Conecte com Linha/Hidrante [H] (1 PA) para obter abastecimento contínuo sem gastar água da ABT.',
        recommendedMode: 'hose_line',
        actionLabel: 'Conectar [H]',
      });
    } else if (
      canHydrantSupplyTruck(state, nearbyHydrant) &&
      (!nearbyHydrant.supplyingTruck ||
        state.waterSystem.truckWaterLiters < state.waterSystem.truckMaxWaterLiters)
    ) {
      prompts.push({
        id: 'hydrant_refill',
        severity: 'action',
        title: 'Hidrante pronto para abastecer a ABT',
        detail: 'Acione Abastecer ABT (1 PA) para puxar linha adutora e recarregar o reservatório da viatura.',
        quickAction: 'refill_truck',
        actionLabel: 'Abastecer ABT',
      });
    }
  }

  // 8. Adjacent unisolated environmental hazard
  const isoRange = getIsolateRange(ff);
  const hazardNear = state.tiles.some((row) =>
    row.some(
      (t) =>
        manhattan(ff.pos, { x: t.x, y: t.y }) <= isoRange &&
        ((t.electricalPanel && !t.electricalShutoff) ||
          (t.gasValve && !t.gasValveClosed) ||
          Boolean(t.hazardFuel)),
    ),
  );
  if (hazardNear && ff.ap >= 1) {
    prompts.push({
      id: 'hazard_nearby',
      severity: 'warning',
      title: 'Risco ambiental próximo',
      detail: 'Use Isolar [J] (1 PA) para desligar quadro elétrico, fechar registro de gás ou neutralizar inflamável.',
      recommendedMode: 'isolate',
      actionLabel: 'Isolar [J]',
    });
  }

  // 9. Adjacent unrevealed POI (?)
  const unrevealedNear = state.pois.find(
    (p) => !p.revealed && !p.rescued && !p.lost && manhattan(ff.pos, p.pos) <= 1,
  );
  if (unrevealedNear && ff.ap >= 1) {
    prompts.push({
      id: 'poi_unrevealed',
      severity: 'action',
      title: 'Ponto suspeito (?) ao alcance',
      detail: 'Use Buscar [I] (1 PA) para confirmar se há uma vítima no cômodo e avaliar seu estado.',
      recommendedMode: 'inspect',
      actionLabel: 'Buscar [I]',
    });
  }

  // 10. Adjacent closed or locked door blocking passage
  if (ff.ap >= 1) {
    let hasLockedDoor = false;
    let hasClosedDoor = false;
    for (const dir of CARDINAL_DIRS) {
      const nx = ff.pos.x + dir.x;
      const ny = ff.pos.y + dir.y;
      if (!inBounds(state, nx, ny)) continue;
      const edge = getEdge(state.edges, ff.pos, { x: nx, y: ny });
      if (!edge) continue;
      if (edge.kind === 'door' && edge.doorState === 'locked') hasLockedDoor = true;
      if (edge.kind === 'door' && edge.doorState === 'closed') hasClosedDoor = true;
    }
    if (hasLockedDoor) {
      prompts.push({
        id: 'locked_door',
        severity: 'action',
        title: 'Porta trancada bloqueando acesso',
        detail: `Use Arrombar [B] (${getBreachCost(ff)} PA) para forçar a entrada e abrir passagem para a equipe.`,
        recommendedMode: 'breach',
        actionLabel: 'Arrombar [B]',
      });
    } else if (hasClosedDoor) {
      prompts.push({
        id: 'closed_door',
        severity: 'info',
        title: 'Porta fechada adjacente',
        detail: 'Use Porta [D] (1 PA) para abrir passagem — ou mantenha fechada para conter fumaça e chamas.',
        recommendedMode: 'door',
        actionLabel: 'Porta [D]',
      });
    }
  }

  // 11. Resupply suggestion when on ABT/Safe Zone with low air or empty extinguisher
  const ext = ff.equipment.find((e) => e.kind === 'extinguisher');
  const needsResupply =
    ff.air <= 70 ||
    ff.heat >= 35 ||
    (ext && ext.maxCharges !== undefined && (ext.charges ?? 0) < ext.maxCharges);
  if (needsResupply && isResupplyTile(state, ff.pos) && ff.ap >= 1) {
    prompts.push({
      id: 'resupply_abt',
      severity: 'info',
      title: 'Reabastecimento disponível na ABT',
      detail: 'Use ABT Reabast. [U] (1 PA) para recarregar EPR, extintor e aliviar calor/exposição.',
      quickAction: 'resupply',
      actionLabel: 'Reabastecer [U]',
    });
  }

  // Sort by severity priority so the single most relevant teaching hint appears first
  const priorityOrder: Record<SituationalSeverity, number> = {
    critical: 0,
    warning: 1,
    action: 2,
    info: 3,
  };
  return prompts.sort((a, b) => priorityOrder[a.severity] - priorityOrder[b.severity]);
}

/**
 * Evaluates EVERY existing tactical action for the selected firefighter with:
 * - exact PA cost & disabled reason
 * - live valid-target count (contextRelevant) so the HUD highlights what matters right now
 * - zero removal of existing mechanics!
 */
export function evaluateFirefighterActions(
  state: TacticalGameState,
  ff: Firefighter,
): ActionAvailability[] {
  const isDown = ff.status === 'incapacitated';
  const ext = ff.equipment.find((e) => e.kind === 'extinguisher');
  const thermal = ff.equipment.find((e) => e.kind === 'thermal_camera');
  const hasHose = ff.equipment.some((e) => e.kind === 'hose');
  const hasExtItem = Boolean(ext);
  const hasThermalItem = Boolean(thermal);
  const activeHoseLine = getFirefighterHoseLine(state, ff.id);

  const hoseAttackCheck = hasHose
    ? validateHoseWaterDelivery(
        state,
        ff.id,
        WATER_CONFIG.hoseAttackWaterLiters,
        WATER_CONFIG.hoseAttackFlowDemandLpm,
      )
    : null;
  const hoseProtectCheck = hasHose
    ? validateHoseWaterDelivery(
        state,
        ff.id,
        WATER_CONFIG.hoseProtectWaterLiters,
        WATER_CONFIG.hoseProtectFlowDemandLpm,
      )
    : null;

  const canProtect = Boolean(hoseProtectCheck?.ok) || hasEquipment(ff, 'extinguisher');
  const breachCost = getBreachCost(ff);
  const carryFast =
    ff.specialty === 'paramedic' ||
    Boolean(ff.perks?.includes('fast_extract')) ||
    Boolean(ff.perks?.includes('aph_rapid_evac'));
  const carriedVictim = ff.carryingId
    ? state.pois.find((p) => p.id === ff.carryingId)
    : undefined;
  const moveStepCost = ff.carryingId
    ? carryFast || carriedVictim?.transportPrepared
      ? 1
      : 2
    : 1;

  const nearAnyHydrant = state.waterSystem.hydrants.some(
    (h) => h.operational && manhattan(ff.pos, h.pos) <= 2,
  );

  const countTargets = (mode: ActionMode): number => {
    if (isDown || ff.ap <= 0) return 0;
    return getValidTargetsForMode(state, ff, mode).length;
  };

  const baseReason = (cost: number): string | null => {
    if (isDown) return `${ff.name} está incapacitado(a).`;
    if (ff.ap < cost) return `Requer ${cost} PA (restam ${ff.ap} PA neste turno).`;
    return null;
  };

  const moveTargets = countTargets('move');
  const hoseLineTargets = countTargets('hose_line');
  const hoseTargets = countTargets('hose');
  const foamTargets = countTargets('foam');
  const ladderTargets = countTargets('ladder');
  const extTargets = countTargets('extinguisher');
  const protectTargets = countTargets('protect');
  const isolateTargets = countTargets('isolate');
  const thermalTargets = countTargets('thermal');
  const doorTargets = countTargets('door');
  const breachTargets = countTargets('breach');
  const inspectTargets = countTargets('inspect');
  const firstAidTargets = countTargets('first_aid');
  const carryTargets = countTargets('carry');
  const tradeTargets = countTargets('trade');
  const supportTargets = countTargets('support');

  const foamLiters = state.waterSystem.foamLiters ?? FOAM_CONFIG.defaultTankLiters;
  const foamCharges = Math.floor(foamLiters / FOAM_CONFIG.dischargeLiters);

  const hoseDisabledReason =
    baseReason(1) ??
    (!hasEquipment(ff, 'hose')
      ? 'Este bombeiro não porta mangueira.'
      : hoseAttackCheck && !hoseAttackCheck.ok
        ? hoseAttackCheck.reason ?? 'Linha sem abastecimento de água.'
        : null);

  const foamDisabledReason =
    baseReason(1) ??
    (foamLiters < FOAM_CONFIG.dischargeLiters
      ? 'Reserva de Espuma LGE esgotada na ABT-04.'
      : null);

  const ladderDisabledReason =
    baseReason(1) ??
    (ladderTargets === 0
      ? state.mission.hasSecondFloor
        ? 'Aproxime-se da viatura ABT-04 ou da varanda do 2º pavimento para usar a escada.'
        : 'Aproxime-se de uma janela externa fechada para apoiar a escada.'
      : null);

  const extDisabledReason =
    baseReason(1) ??
    (!hasEquipment(ff, 'extinguisher')
      ? 'Extintor sem cargas — recarregue na ABT [U].'
      : null);

  const protectDisabledReason =
    baseReason(1) ??
    (!canProtect
      ? hoseProtectCheck && !hoseProtectCheck.ok
        ? hoseProtectCheck.reason
        : 'Requer linha de mangueira pressurizada ou carga de extintor.'
      : null);

  const thermalDisabledReason =
    baseReason(1) ??
    (!hasEquipment(ff, 'thermal_camera')
      ? 'Câmera térmica sem cargas — recarregue na ABT [U].'
      : null);

  const supportDisabledReason =
    baseReason(1) ??
    (ff.usedSupportThisTurn ? 'Apoio tático já utilizado neste turno.' : null);

  const actions: ActionAvailability[] = [
    {
      mode: 'move',
      label: 'Mover',
      shortDescription: 'Desloca o bombeiro para uma célula alcançável destacada em azul.',
      keyHint: 'Q',
      apCost: moveStepCost,
      costLabel: `${moveStepCost} PA`,
      disabled: isDown || ff.ap < 1,
      disabledReason: baseReason(1),
      visible: true,
      contextRelevant: true,
      validTargetCount: moveTargets,
      category: 'movimento',
    },
    {
      mode: 'hose_line',
      label:
        activeHoseLine && activeHoseLine.status !== 'connected'
          ? 'Reconectar'
          : hasHose
            ? 'Linha'
            : 'Hidrante',
      shortDescription:
        activeHoseLine && activeHoseLine.status !== 'connected'
          ? 'Reconecta a mangueira à ABT-04 ou hidrante conectado (clique na ABT, hidrante ou no próprio bombeiro, máx. 8 cél.).'
          : 'Conecta hidrante (abastecimento contínuo) ou estende mangueira até 8 células.',
      keyHint: 'H',
      apCost: 1,
      costLabel: '1 PA',
      disabled: isDown || ff.ap < 1,
      disabledReason: baseReason(1),
      visible: hasHose || nearAnyHydrant,
      contextRelevant:
        Boolean(activeHoseLine && activeHoseLine.status !== 'connected') ||
        (hoseLineTargets > 0 && (!activeHoseLine || nearAnyHydrant)),
      validTargetCount: hoseLineTargets,
      category: 'combate',
    },
    {
      mode: 'hose',
      label: 'Mangueira',
      shortDescription: `Combate chamas e brasas à distância (-${WATER_CONFIG.hoseAttackWaterLiters} L por disparo).`,
      keyHint: 'W',
      apCost: 1,
      costLabel: '1 PA',
      disabled: Boolean(hoseDisabledReason),
      disabledReason: hoseDisabledReason,
      visible: hasHose,
      contextRelevant: hoseTargets > 0 || Boolean(activeHoseLine?.status === 'connected'),
      validTargetCount: hoseTargets,
      category: 'combate',
    },
    {
      mode: 'foam',
      label: `Espuma LGE (${foamCharges})`,
      shortDescription: `Aplica manta de espuma LGE (-${FOAM_CONFIG.dischargeLiters} L): abafa fogo Classe B/inflamáveis e bloqueia avanço por ${FOAM_CONFIG.blanketTurns} turnos.`,
      keyHint: 'Y',
      apCost: 1,
      costLabel: '1 PA',
      disabled: Boolean(foamDisabledReason),
      disabledReason: foamDisabledReason,
      visible: true,
      contextRelevant: foamTargets > 0 || state.mission.scenarioType === 'posto' || state.mission.scenarioType === 'industrial',
      validTargetCount: foamTargets,
      category: 'combate',
    },
    {
      mode: 'ladder',
      label: 'Escada',
      shortDescription: state.mission.hasSecondFloor
        ? 'Sobe ou desce pela escada estendida da ABT-04 entre a Zona Segura e o 2º pavimento.'
        : 'Posiciona escada de acesso em janela externa fechada para entrada e ventilação.',
      keyHint: 'G',
      apCost: 1,
      costLabel: '1 PA',
      disabled: Boolean(ladderDisabledReason),
      disabledReason: ladderDisabledReason,
      visible: true,
      contextRelevant: ladderTargets > 0 || Boolean(state.mission.hasSecondFloor),
      validTargetCount: ladderTargets,
      category: 'intervencao',
    },
    {
      mode: 'extinguisher',
      label: `Extintor (${ext?.charges ?? 0})`,
      shortDescription: 'Combate foco adjacente sem depender de água ou linha de mangueira.',
      keyHint: 'E',
      apCost: 1,
      costLabel: '1 PA',
      disabled: Boolean(extDisabledReason),
      disabledReason: extDisabledReason,
      visible: hasExtItem,
      contextRelevant: extTargets > 0,
      validTargetCount: extTargets,
      category: 'combate',
    },
    {
      mode: 'first_aid',
      label: 'APH',
      shortDescription: 'Triagem, controle de hemorragia, acalmamento, estabilização e socorro a aliados.',
      keyHint: 'F',
      apCost: 1,
      costLabel: '1 PA',
      disabled: isDown || ff.ap < 1,
      disabledReason: baseReason(1),
      visible: true,
      contextRelevant: firstAidTargets > 0 || ff.specialty === 'paramedic',
      validTargetCount: firstAidTargets,
      category: 'resgate',
    },
    {
      mode: 'carry',
      label: ff.carryingId ? 'Soltar' : ff.escortingVictimId ? 'Concluir' : 'Evacuar',
      shortDescription: ff.carryingId
        ? 'Pousa ou entrega a vítima transportada (evite largar em área de fumaça/fogo).'
        : ff.escortingVictimId
          ? 'Conclui ou interrompe a condução a pé da vítima.'
          : 'Conduz vítima cooperativa a pé ou carrega vítima incapacitada até a Zona Segura.',
      keyHint: 'C',
      apCost: 1,
      costLabel: '1 PA',
      disabled: isDown || ff.ap < 1,
      disabledReason: baseReason(1),
      visible: true,
      contextRelevant: carryTargets > 0 || Boolean(ff.carryingId || ff.escortingVictimId),
      validTargetCount: carryTargets,
      category: 'resgate',
    },
    {
      mode: 'inspect',
      label: 'Buscar',
      shortDescription: 'Investiga pontos suspeitos (?) e cômodos adjacentes para revelar vítimas.',
      keyHint: 'I',
      apCost: 1,
      costLabel: '1 PA',
      disabled: isDown || ff.ap < 1,
      disabledReason: baseReason(1),
      visible: true,
      contextRelevant: inspectTargets > 0,
      validTargetCount: inspectTargets,
      category: 'resgate',
    },
    {
      mode: 'thermal',
      label: `Térmica (${thermal?.charges ?? 0})`,
      shortDescription: 'Varredura térmica através de fumaça densa e paredes para localizar sinais de vida.',
      keyHint: 'T',
      apCost: 1,
      costLabel: '1 PA',
      disabled: Boolean(thermalDisabledReason),
      disabledReason: thermalDisabledReason,
      visible: hasThermalItem,
      contextRelevant: hasThermalItem && (thermal?.charges ?? 0) > 0,
      validTargetCount: thermalTargets,
      category: 'resgate',
    },
    {
      mode: 'isolate',
      label: 'Isolar',
      shortDescription: 'Desliga quadros elétricos, fecha registros de gás/combustível e resfria inflamáveis.',
      keyHint: 'J',
      apCost: 1,
      costLabel: '1 PA',
      disabled: isDown || ff.ap < 1,
      disabledReason: baseReason(1),
      visible: true,
      contextRelevant: isolateTargets > 0,
      validTargetCount: isolateTargets,
      category: 'intervencao',
    },
    {
      mode: 'door',
      label: 'Porta',
      shortDescription: 'Abre ou fecha portas/janelas adjacentes (fechar reduz propagação de fogo e fumaça).',
      keyHint: 'D',
      apCost: 1,
      costLabel: '1 PA',
      disabled: isDown || ff.ap < 1,
      disabledReason: baseReason(1),
      visible: true,
      contextRelevant: doorTargets > 0,
      validTargetCount: doorTargets,
      category: 'intervencao',
    },
    {
      mode: 'breach',
      label: 'Arrombar',
      shortDescription: 'Força portas trancadas, remove escombros, abre divisórias e desencarcera vítimas presas.',
      keyHint: 'B',
      apCost: breachCost,
      costLabel: `${breachCost} PA`,
      disabled: isDown || ff.ap < breachCost,
      disabledReason: baseReason(breachCost),
      visible: true,
      contextRelevant: breachTargets > 0,
      validTargetCount: breachTargets,
      category: 'intervencao',
    },
    {
      mode: 'protect',
      label: 'Proteger',
      shortDescription: 'Cria linha de contenção úmida ou aceiro para barrar o avanço das chamas.',
      keyHint: 'Z',
      apCost: 1,
      costLabel: '1 PA',
      disabled: Boolean(protectDisabledReason),
      disabledReason: protectDisabledReason,
      visible: hasHose || hasExtItem,
      contextRelevant: protectTargets > 0 && hasHose && Boolean(activeHoseLine?.status === 'connected'),
      validTargetCount: protectTargets,
      category: 'combate',
    },
    {
      mode: 'support',
      label: 'Apoio',
      shortDescription: 'Coordena um colega até 3 células concedendo +1 PA neste turno (1x por turno).',
      keyHint: 'O',
      apCost: 1,
      costLabel: '1 PA',
      disabled: Boolean(supportDisabledReason),
      disabledReason: supportDisabledReason,
      visible: true,
      contextRelevant: false,
      validTargetCount: supportTargets,
      category: 'equipe',
    },
    {
      mode: 'trade',
      label: 'Trocar',
      shortDescription: 'Transfere a ferramenta principal para um bombeiro adjacente.',
      keyHint: 'X',
      apCost: 1,
      costLabel: '1 PA',
      disabled: isDown || ff.ap < 1,
      disabledReason: baseReason(1),
      visible: true,
      contextRelevant: false,
      validTargetCount: tradeTargets,
      category: 'equipe',
    },
  ];

  return actions.filter((a) => a.visible);
}

/**
 * Summarizes whether a firefighter has acted, still has actions, or is done/down in the turn,
 * avoiding color-only signaling in the squad strip.
 */
export function getFirefighterTurnBadge(ff: Firefighter): {
  kind: 'down' | 'done' | 'acted' | 'ready';
  label: string;
} {
  if (ff.status === 'incapacitated') return { kind: 'down', label: 'Incap.' };
  if (ff.ap <= 0) return { kind: 'done', label: 'Agiu' };
  const cond = ff.operationalCondition ?? computeFirefighterOperationalCondition(ff);
  if (cond === 'ferido') return { kind: 'acted', label: 'Ferido' };
  if (cond === 'exposto') return { kind: 'acted', label: 'Exposto' };
  if (ff.ap < ff.maxAp) return { kind: 'acted', label: 'Em ação' };
  return { kind: 'ready', label: 'Pronto' };
}
