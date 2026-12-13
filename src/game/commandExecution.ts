import {
  getValidTargetsForMode,
  hasEquipment,
  performBreach,
  performCarryOrDrop,
  performConnectHydrant,
  performFightFire,
  performFirstAid,
  performInspect,
  performIsolate,
  performMove,
  performProtect,
  performReconnectBestHoseLine,
  performResupply,
  performThermalScan,
  performToggleEdge,
} from './actions';
import { ensureCommandState, ORDER_CATALOG } from './command';
import { computeReachableTiles, inBounds, isResupplyTile, isSafeZoneTile, manhattan, posEqual } from './map';
import { ActionResult, Firefighter, GridPos, OperationalOrder, TacticalGameState } from './types';
import { getFirefighterHoseLine, validateHoseWaterDelivery, WATER_CONFIG } from './water';

function markOrderBlocked(
  state: TacticalGameState,
  order: OperationalOrder,
  reason: string,
): ActionResult {
  if (!state.operations?.command) {
    return { state, ok: false, message: reason, sound: 'error' };
  }
  const cmd = state.operations.command;
  const nextOrders = cmd.orders.map((o) =>
    o.id === order.id
      ? { ...o, status: 'blocked' as const, statusReason: reason, updatedTurn: state.turn }
      : o,
  );
  const radioText = `Comandante, ordem "${ORDER_CATALOG[order.kind].shortLabel}" impedida: ${reason}`;
  const existingRadio = state.operations.radioMessages.some(
    (m) => m.turn === state.turn && m.sender === 'guarnicao' && m.text === radioText,
  );
  const nextRadio = existingRadio
    ? state.operations.radioMessages
    : [
        {
          id: `rad_blk_${state.turn}_${state.operations.radioMessages.length + 1}`,
          turn: state.turn,
          timestamp: state.operations.radioMessages[0]?.timestamp ?? `T${state.turn}`,
          sender: 'guarnicao' as const,
          senderLabel: order.assigneeCallsign,
          text: radioText,
          severity: 'warning' as const,
          pos: order.targetPos,
          unread: true,
        },
        ...state.operations.radioMessages,
      ].slice(0, 50);

  return {
    state: {
      ...state,
      operations: {
        ...state.operations,
        radioMessages: nextRadio,
        command: {
          ...cmd,
          orders: nextOrders,
        },
      },
      actionLog: [`[${order.assigneeCallsign}] ${reason}`, ...state.actionLog].slice(0, 18),
    },
    ok: false,
    message: reason,
    sound: 'error',
  };
}

/**
 * Picks at most 1 reachable step closer to a goal tile (respecting real movement cost, doors, fire, rubble).
 */
function pickBestStepToward(
  state: TacticalGameState,
  ff: Firefighter,
  goal: GridPos,
): GridPos | null {
  const reachable = computeReachableTiles(state, ff);
  let bestPos: GridPos | null = null;
  let bestDist = manhattan(ff.pos, goal);
  let bestCost = Infinity;

  for (const node of reachable.values()) {
    const d = manhattan(node.pos, goal);
    if (d < bestDist || (d === bestDist && node.cost < bestCost)) {
      bestDist = d;
      bestCost = node.cost;
      bestPos = node.pos;
    }
  }
  return bestPos;
}

/**
 * Executes AT MOST ONE concrete, rule-validated game action toward an assigned operational order.
 * Strictly obeys AP, equipment, hose water/line, range, doors, obstacles, and perceived knowledge.
 * Never auto-plays multiple turns or cheats around game rules.
 */
export function executeOperationalOrderStep(
  state: TacticalGameState,
  orderId: string,
): ActionResult {
  if (!state.operations) {
    return { state, ok: false, message: 'Central de comando indisponível.', sound: 'error' };
  }
  const cmd = ensureCommandState(state);
  const order = cmd.orders.find((o) => o.id === orderId);
  if (!order) {
    return { state, ok: false, message: 'Ordem operacional não encontrada.', sound: 'error' };
  }
  if (order.status === 'completed' || order.status === 'cancelled') {
    return { state, ok: false, message: 'Esta ordem já foi encerrada.', sound: 'error' };
  }

  const ff = state.firefighters.find((f) => f.id === order.assigneeId);
  if (!ff) {
    return markOrderBlocked(state, order, 'Bombeiro designado não encontrado.');
  }
  if (ff.status === 'incapacitated') {
    return markOrderBlocked(state, order, `${ff.callsign} está incapacitado.`);
  }

  if (order.kind === 'aguardar') {
    return {
      state,
      ok: true,
      message: `${ff.callsign} mantém posição em prontidão aguardando instruções.`,
      sound: 'support',
    };
  }

  if (ff.ap < 1) {
    return markOrderBlocked(
      state,
      order,
      `${ff.callsign} está sem pontos de ação (0 PA) neste turno.`,
    );
  }

  // 1. AVANÇAR PARA POSIÇÃO
  if (order.kind === 'avancar') {
    if (!order.targetPos || !inBounds(state, order.targetPos.x, order.targetPos.y)) {
      return markOrderBlocked(state, order, 'Defina uma posição alvo no mapa para avançar.');
    }
    if (posEqual(ff.pos, order.targetPos)) {
      return {
        state,
        ok: true,
        message: `${ff.callsign} já está posicionado no destino designado.`,
        sound: 'support',
      };
    }
    const reachable = computeReachableTiles(state, ff);
    const direct = reachable.get(`${order.targetPos.x},${order.targetPos.y}`);
    if (direct) {
      return performMove(state, ff.id, order.targetPos);
    }
    // Check if an adjacent closed door blocks the immediate route toward goal
    const doorTargets = getValidTargetsForMode(state, ff, 'door');
    const doorToward = doorTargets.find(
      (p) => manhattan(p, order.targetPos!) < manhattan(ff.pos, order.targetPos!),
    );
    if (doorToward) {
      return performToggleEdge(state, ff.id, doorToward);
    }
    const step = pickBestStepToward(state, ff, order.targetPos);
    if (step) {
      return performMove(state, ff.id, step);
    }
    return markOrderBlocked(
      state,
      order,
      'Rota até o destino obstruída por porta trancada, chamas intensas ou escombros.',
    );
  }

  // 2. MONTAR / REPOSICIONAR LINHA DE MANGUEIRA
  if (order.kind === 'montar_linha') {
    if (!hasEquipment(ff, 'hose')) {
      return markOrderBlocked(state, order, `${ff.callsign} não porta mangueira.`);
    }
    // Prefer connecting adjacent unconnected hydrant if present
    const adjHyd = state.waterSystem.hydrants.find(
      (h) => h.operational && !h.connected && manhattan(ff.pos, h.pos) <= 1,
    );
    if (adjHyd) {
      return performConnectHydrant(state, ff.id, adjHyd.pos);
    }
    const res = performReconnectBestHoseLine(state, ff.id);
    if (!res.ok) {
      return markOrderBlocked(state, order, res.message);
    }
    return res;
  }

  // 3. COMBATER INCÊNDIO
  if (order.kind === 'combater_incendio') {
    const hasHose = hasEquipment(ff, 'hose');
    const hasExt = hasEquipment(ff, 'extinguisher');
    if (!hasHose && !hasExt) {
      return markOrderBlocked(state, order, `${ff.callsign} está sem mangueira ou extintor disponível.`);
    }

    const hoseTargets = hasHose ? getValidTargetsForMode(state, ff, 'hose') : [];
    const extTargets = hasExt ? getValidTargetsForMode(state, ff, 'extinguisher') : [];

    // Filter to perceived fire tiles only
    const pickFireTarget = (list: GridPos[]): GridPos | undefined => {
      if (order.targetPos && list.some((p) => posEqual(p, order.targetPos!))) {
        return order.targetPos;
      }
      const perceived = list.filter((p) => {
        const t = state.tiles[p.y][p.x];
        return t.visible || t.explored || t.thermalRevealed;
      });
      perceived.sort((a, b) => state.tiles[b.y][b.x].fire - state.tiles[a.y][a.x].fire);
      return perceived[0];
    };

    const hoseTarget = pickFireTarget(hoseTargets);
    if (hoseTarget) {
      return performFightFire(state, ff.id, hoseTarget, 'hose');
    }
    const extTarget = pickFireTarget(extTargets);
    if (extTarget) {
      return performFightFire(state, ff.id, extTarget, 'extinguisher');
    }

    // If hose is carried but not connected/pressurized, report exact water/line blocker
    if (hasHose && !hasExt) {
      const check = validateHoseWaterDelivery(
        state,
        ff.id,
        WATER_CONFIG.hoseAttackWaterLiters,
        WATER_CONFIG.hoseAttackFlowDemandLpm,
      );
      if (!check.ok) {
        return markOrderBlocked(state, order, check.reason);
      }
    }

    // Otherwise move 1 step toward designated fire target or closest perceived fire
    let fireGoal: GridPos | null = null;
    if (
      order.targetPos &&
      (state.tiles[order.targetPos.y][order.targetPos.x].visible ||
        state.tiles[order.targetPos.y][order.targetPos.x].explored) &&
      (state.tiles[order.targetPos.y][order.targetPos.x].fire > 0 ||
        state.tiles[order.targetPos.y][order.targetPos.x].ember)
    ) {
      fireGoal = order.targetPos;
    } else {
      let bestDist = Infinity;
      for (let y = 0; y < state.height; y++) {
        for (let x = 0; x < state.width; x++) {
          const t = state.tiles[y][x];
          if ((t.visible || t.explored) && (t.fire > 0 || t.ember)) {
            const d = manhattan(ff.pos, { x, y });
            if (d < bestDist) {
              bestDist = d;
              fireGoal = { x, y };
            }
          }
        }
      }
    }

    if (fireGoal) {
      const step = pickBestStepToward(state, ff, fireGoal);
      if (step) return performMove(state, ff.id, step);
    }

    return markOrderBlocked(
      state,
      order,
      'Nenhum foco de incêndio percebido ao alcance ou linha de combate bloqueada.',
    );
  }

  // 4. INVESTIGAR AMBIENTE / OCORRÊNCIA
  if (order.kind === 'investigar') {
    const inspectTargets = getValidTargetsForMode(state, ff, 'inspect');
    if (inspectTargets.length > 0) {
      const chosen =
        (order.targetPos && inspectTargets.find((p) => posEqual(p, order.targetPos!))) ??
        inspectTargets[0];
      return performInspect(state, ff.id, chosen);
    }
    if (hasEquipment(ff, 'thermal_camera')) {
      return performThermalScan(state, ff.id, order.targetPos ?? ff.pos);
    }
    if (order.targetPos) {
      const step = pickBestStepToward(state, ff, order.targetPos);
      if (step) return performMove(state, ff.id, step);
    }
    return markOrderBlocked(
      state,
      order,
      'Sem área adjacente para inspecionar nem câmera térmica disponível — avance primeiro.',
    );
  }

  // 5. VENTILAR AMBIENTE
  if (order.kind === 'ventilar') {
    const doorTargets = getValidTargetsForMode(state, ff, 'door');
    // Prefer opening a closed window/door
    const closedOpening = doorTargets.find((p) => {
      const key =
        ff.pos.x < p.x || (ff.pos.x === p.x && ff.pos.y < p.y)
          ? `${ff.pos.x},${ff.pos.y}|${p.x},${p.y}`
          : `${p.x},${p.y}|${ff.pos.x},${ff.pos.y}`;
      const e = state.edges[key];
      return (
        (e?.kind === 'window' && e.windowState === 'closed') ||
        (e?.kind === 'door' && e.doorState === 'closed')
      );
    });
    if (closedOpening) {
      return performToggleEdge(state, ff.id, closedOpening);
    }
    const breachTargets = getValidTargetsForMode(state, ff, 'breach');
    if (breachTargets.length > 0) {
      return performBreach(state, ff.id, breachTargets[0]);
    }
    if (order.targetPos) {
      const step = pickBestStepToward(state, ff, order.targetPos);
      if (step) return performMove(state, ff.id, step);
    }
    return markOrderBlocked(
      state,
      order,
      'Nenhuma janela ou porta fechada adjacente para ventilação.',
    );
  }

  // 6. RESGATAR VÍTIMA
  if (order.kind === 'resgatar_vitima') {
    // If already carrying/escorting a victim, move toward closest safe zone tile!
    if (ff.carryingId || ff.escortingVictimId) {
      const safeGoal = state.mission.safeZoneTiles.reduce((best, cur) =>
        manhattan(ff.pos, cur) < manhattan(ff.pos, best) ? cur : best,
      );
      const step = pickBestStepToward(state, ff, safeGoal);
      if (step) return performMove(state, ff.id, step);
      return markOrderBlocked(state, order, 'Rota de evacuação até a Zona Segura obstruída.');
    }

    // If adjacent to a revealed victim that needs first aid / bleeding control and ff has medkit
    const aidTargets = getValidTargetsForMode(state, ff, 'first_aid');
    const criticalAdjVictim = state.pois.find(
      (p) =>
        p.kind === 'victim' &&
        p.revealed &&
        !p.rescued &&
        !p.lost &&
        !p.carriedBy &&
        !p.stabilized &&
        (p.bleeding || p.health <= 55) &&
        aidTargets.some((t) => posEqual(t, p.pos)),
    );
    if (criticalAdjVictim && hasEquipment(ff, 'medkit')) {
      return performFirstAid(state, ff.id, criticalAdjVictim.pos);
    }

    // If adjacent to a trapped victim, extricate via breach
    const trappedAdj = state.pois.find(
      (p) =>
        p.kind === 'victim' &&
        p.revealed &&
        !p.rescued &&
        !p.lost &&
        (p.trappedInRubble || p.behaviorState === 'trapped') &&
        manhattan(ff.pos, p.pos) <= 1,
    );
    if (trappedAdj) {
      const res = performBreach(state, ff.id, trappedAdj.pos);
      return res.ok ? res : markOrderBlocked(state, order, res.message);
    }

    // If adjacent to a revealed victim, pick up / escort
    const carryTargets = getValidTargetsForMode(state, ff, 'carry');
    if (carryTargets.length > 0) {
      return performCarryOrDrop(state, ff.id, carryTargets[0]);
    }

    // Otherwise move 1 step toward closest KNOWN (revealed or thermally identified) victim
    const knownVictims = state.pois.filter(
      (p) => p.kind === 'victim' && (p.revealed || p.thermalIdentified) && !p.rescued && !p.lost && !p.carriedBy,
    );
    const goalPos =
      order.targetPos ??
      knownVictims.sort((a, b) => manhattan(ff.pos, a.pos) - manhattan(ff.pos, b.pos))[0]?.pos;
    if (goalPos) {
      const step = pickBestStepToward(state, ff, goalPos);
      if (step) return performMove(state, ff.id, step);
    }

    return markOrderBlocked(
      state,
      order,
      'Nenhuma vítima localizada ao alcance — realize reconhecimento primeiro.',
    );
  }

  // 7. ISOLAR ÁREA DE RISCO
  if (order.kind === 'isolar_risco') {
    const isoTargets = getValidTargetsForMode(state, ff, 'isolate');
    if (isoTargets.length > 0) {
      const chosen =
        (order.targetPos && isoTargets.find((p) => posEqual(p, order.targetPos!))) ?? isoTargets[0];
      return performIsolate(state, ff.id, chosen);
    }
    // Move toward closest PERCEIVED isolable hazard
    let hazardGoal: GridPos | null = null;
    if (order.targetPos) {
      hazardGoal = order.targetPos;
    } else {
      let bestDist = Infinity;
      for (let y = 0; y < state.height; y++) {
        for (let x = 0; x < state.width; x++) {
          const t = state.tiles[y][x];
          if (!t.visible && !t.explored) continue;
          const isolable =
            (t.electricalPanel && !t.electricalShutoff) ||
            (t.gasValve && !t.gasValveClosed) ||
            (t.hazardFuel && t.fire === 0);
          if (isolable) {
            const d = manhattan(ff.pos, { x, y });
            if (d < bestDist) {
              bestDist = d;
              hazardGoal = { x, y };
            }
          }
        }
      }
    }
    if (hazardGoal) {
      const step = pickBestStepToward(state, ff, hazardGoal);
      if (step) return performMove(state, ff.id, step);
    }
    return markOrderBlocked(
      state,
      order,
      'Nenhum quadro elétrico, registro de gás ou inflamável reconhecido ao alcance.',
    );
  }

  // 8. PROTEGER EXPOSIÇÃO
  if (order.kind === 'proteger_exposicao') {
    const protTargets = getValidTargetsForMode(state, ff, 'protect');
    if (protTargets.length > 0) {
      const chosen =
        (order.targetPos && protTargets.find((p) => posEqual(p, order.targetPos!))) ??
        // Prefer easternmost tile if neighbor exposure mission
        (state.mission.hasNeighborExposure
          ? [...protTargets].sort((a, b) => b.x - a.x)[0]
          : protTargets[0]);
      return performProtect(state, ff.id, chosen);
    }
    if (hasEquipment(ff, 'hose')) {
      const line = getFirefighterHoseLine(state, ff.id);
      if (!line || line.status !== 'connected') {
        return markOrderBlocked(
          state,
          order,
          'Linha de mangueira não pressurizada — monte a linha antes de proteger exposição.',
        );
      }
    }
    if (order.targetPos) {
      const step = pickBestStepToward(state, ff, order.targetPos);
      if (step) return performMove(state, ff.id, step);
    }
    return markOrderBlocked(
      state,
      order,
      'Nenhuma célula interna/divisa válida ao alcance para estabelecer linha de proteção.',
    );
  }

  // 9. RECUAR / EVACUAR
  if (order.kind === 'recuar_evacuar') {
    if (isSafeZoneTile(state, ff.pos)) {
      if (isResupplyTile(state, ff.pos) && (ff.air < 90 || ff.heat >= 25 || ff.exhaustion >= 25)) {
        return performResupply(state, ff.id);
      }
      return {
        state,
        ok: true,
        message: `${ff.callsign} já está em segurança na Zona Segura.`,
        sound: 'support',
      };
    }
    const safeGoal = state.mission.safeZoneTiles.reduce((best, cur) =>
      manhattan(ff.pos, cur) < manhattan(ff.pos, best) ? cur : best,
    );
    const step = pickBestStepToward(state, ff, safeGoal);
    if (step) return performMove(state, ff.id, step);
    return markOrderBlocked(
      state,
      order,
      'Rota de recuo para a Zona Segura bloqueada — abra acesso ou remova obstáculo.',
    );
  }

  return markOrderBlocked(state, order, 'Ordem não pôde ser executada nas condições atuais.');
}

export interface BatchOrderStepDetail {
  orderId: string;
  callsign: string;
  ok: boolean;
  message: string;
}

export interface BatchOrderExecutionResult {
  state: TacticalGameState;
  ok: boolean;
  executedCount: number;
  blockedCount: number;
  steps: BatchOrderStepDetail[];
  message: string;
  fxPos?: GridPos;
}

/**
 * Returns all currently active orders (pending or in_progress) eligible for batch step execution.
 */
export function getExecutableActiveOrders(state: TacticalGameState): OperationalOrder[] {
  const cmd = ensureCommandState(state);
  return cmd.orders.filter(
    (o) =>
      (o.status === 'pending' || o.status === 'in_progress') &&
      o.kind !== 'aguardar',
  );
}

/**
 * Executes 1 concrete, rule-validated step for each active operational order in sequence ("lote").
 * Strictly obeys AP, equipment, water, obstacles, and stops immediately if the mission concludes.
 */
export function executeActiveOperationalOrdersBatch(
  state: TacticalGameState,
): BatchOrderExecutionResult {
  if (!state.operations) {
    return {
      state,
      ok: false,
      executedCount: 0,
      blockedCount: 0,
      steps: [],
      message: 'Central de comando indisponível.',
    };
  }

  const activeOrders = getExecutableActiveOrders(state);
  if (activeOrders.length === 0) {
    return {
      state,
      ok: false,
      executedCount: 0,
      blockedCount: 0,
      steps: [],
      message: 'Nenhuma ordem ativa disponível para execução em lote.',
    };
  }

  let current = state;
  let executedCount = 0;
  let blockedCount = 0;
  let lastFxPos: GridPos | undefined;
  const steps: BatchOrderStepDetail[] = [];

  for (const order of activeOrders) {
    if (current.phase !== 'playing') break;
    // Re-check latest status in case an earlier step already completed or cancelled it
    const latest = current.operations?.command?.orders.find((o) => o.id === order.id);
    if (!latest || (latest.status !== 'pending' && latest.status !== 'in_progress')) {
      continue;
    }

    const res = executeOperationalOrderStep(current, latest.id);
    current = res.state;
    steps.push({
      orderId: latest.id,
      callsign: latest.assigneeCallsign,
      ok: res.ok,
      message: res.message,
    });
    if (res.ok) {
      executedCount += 1;
      if (res.fxPos) lastFxPos = res.fxPos;
    } else {
      blockedCount += 1;
    }
  }

  let message: string;
  if (executedCount > 0 && blockedCount > 0) {
    message = `Lote executado: ${executedCount} ordem(ns) avançaram, ${blockedCount} impedida(s).`;
  } else if (executedCount > 0) {
    message = `Lote executado: ${executedCount} ordem(ns) ativa(s) avançaram com sucesso.`;
  } else {
    message = `Nenhuma ordem pôde avançar no lote (${blockedCount} impedida(s)).`;
  }

  return {
    state: current,
    ok: executedCount > 0,
    executedCount,
    blockedCount,
    steps,
    message,
    fxPos: lastFxPos,
  };
}

