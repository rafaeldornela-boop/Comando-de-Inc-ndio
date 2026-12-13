import {
  CARDINAL_DIRS,
  getEdge,
  inBounds,
  isEdgePassableForMovement,
  manhattan,
  posEqual,
  posKey,
} from './map';
import {
  GridPos,
  HoseLineState,
  HydrantConfig,
  HydrantState,
  TacticalGameState,
  TurnEvent,
  WaterSourceKind,
  WaterSupplyTelemetry,
  WaterSystemState,
} from './types';

/**
 * Configurable operational parameters for water supply, hydrants, and hose lines.
 */
export const WATER_CONFIG = {
  truckInitialWaterLiters: 1500,
  truckMaxWaterLiters: 1500,
  truckFlowRateLpm: 450,
  defaultHydrantFlowRateLpm: 600,
  hydrantRefillLitersPerAction: 600,
  hydrantAutoRefillPerTurnLiters: 500,
  hoseMaxLengthCells: 8,
  supplyLineMaxLengthCells: 8,
  hoseAttackWaterLiters: 250,
  hoseAttackFlowDemandLpm: 200,
  hoseProtectWaterLiters: 150,
  hoseProtectFlowDemandLpm: 150,
  defaultTruckPos: { x: 0, y: 4 } as GridPos,
} as const;

export const TRUCK_SOURCE_ID = 'abt_truck';

export function createInitialWaterTelemetry(): WaterSupplyTelemetry {
  return {
    totalWaterUsedLiters: 0,
    truckWaterUsedLiters: 0,
    hydrantWaterUsedLiters: 0,
    refillsCount: 0,
    hoseLinesEstablished: 0,
    supplyInterruptions: 0,
    sourcesUsed: [],
  };
}

export function createInitialWaterSystem(
  hydrantConfigs: HydrantConfig[] = [],
  truckInitialPos: GridPos = WATER_CONFIG.defaultTruckPos,
  truckCapacityLiters: number = WATER_CONFIG.truckInitialWaterLiters,
  foamCapacityLiters: number = 120,
): WaterSystemState {
  const hydrants: HydrantState[] = hydrantConfigs.map((h) => ({
    ...h,
    pos: { ...h.pos },
    connected: false,
    supplyingTruck: false,
    operational: true,
  }));

  return {
    truckPos: { ...truckInitialPos },
    truckWaterLiters: truckCapacityLiters,
    truckMaxWaterLiters: truckCapacityLiters,
    truckFlowRateLpm: WATER_CONFIG.truckFlowRateLpm,
    foamLiters: foamCapacityLiters,
    maxFoamLiters: foamCapacityLiters,
    flowUsedThisTurn: {},
    hydrants,
    hoseLines: [],
    telemetry: createInitialWaterTelemetry(),
  };
}

export function cloneWaterSystem(ws: WaterSystemState): WaterSystemState {
  return {
    truckPos: { ...ws.truckPos },
    truckWaterLiters: ws.truckWaterLiters,
    truckMaxWaterLiters: ws.truckMaxWaterLiters,
    truckFlowRateLpm: ws.truckFlowRateLpm,
    foamLiters: ws.foamLiters ?? 120,
    maxFoamLiters: ws.maxFoamLiters ?? 120,
    flowUsedThisTurn: { ...ws.flowUsedThisTurn },
    hydrants: ws.hydrants.map((h) => ({ ...h, pos: { ...h.pos } })),
    hoseLines: ws.hoseLines.map((l) => ({
      ...l,
      sourcePos: { ...l.sourcePos },
      path: l.path.map((p) => ({ ...p })),
    })),
    telemetry: {
      ...ws.telemetry,
      sourcesUsed: [...ws.telemetry.sourcesUsed],
    },
  };
}

export function getTruckWaterPct(ws: WaterSystemState): number {
  if (ws.truckMaxWaterLiters <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((ws.truckWaterLiters / ws.truckMaxWaterLiters) * 100)));
}

export function getFirefighterHoseLine(
  state: Pick<TacticalGameState, 'waterSystem'>,
  ffId: string,
): HoseLineState | undefined {
  return state.waterSystem.hoseLines.find((l) => l.firefighterId === ffId);
}

export function getHydrantAt(
  state: Pick<TacticalGameState, 'waterSystem'>,
  pos: GridPos,
): HydrantState | undefined {
  return state.waterSystem.hydrants.find((h) => posEqual(h.pos, pos));
}

export function getHydrantById(
  state: Pick<TacticalGameState, 'waterSystem'>,
  id: string,
): HydrantState | undefined {
  return state.waterSystem.hydrants.find((h) => h.id === id);
}

export function getHoseLinesCrossingTile(
  state: Pick<TacticalGameState, 'waterSystem'>,
  pos: GridPos,
): HoseLineState[] {
  return state.waterSystem.hoseLines.filter((line) => line.path.some((p) => posEqual(p, pos)));
}

export function isTruckAnchorTile(
  state: Pick<TacticalGameState, 'waterSystem'>,
  pos: GridPos,
): boolean {
  const tp = state.waterSystem.truckPos;
  return posEqual(tp, pos) || (pos.x === tp.x && Math.abs(pos.y - tp.y) <= 1);
}

export function getSourceLabel(
  state: Pick<TacticalGameState, 'waterSystem'>,
  sourceKind: WaterSourceKind,
  sourceId: string,
): string {
  if (sourceKind === 'truck') return 'Viatura ABT-04';
  const hyd = getHydrantById(state, sourceId);
  return hyd ? hyd.name : 'Hidrante';
}

export function getSourceFlowCapacity(
  state: Pick<TacticalGameState, 'waterSystem'>,
  sourceKind: WaterSourceKind,
  sourceId: string,
): number {
  if (sourceKind === 'truck') return state.waterSystem.truckFlowRateLpm;
  const hyd = getHydrantById(state, sourceId);
  return hyd?.operational && hyd.connected ? hyd.flowRateLpm : 0;
}

export function getSourceRemainingFlow(
  state: Pick<TacticalGameState, 'waterSystem'>,
  sourceKind: WaterSourceKind,
  sourceId: string,
): number {
  const cap = getSourceFlowCapacity(state, sourceKind, sourceId);
  const used = state.waterSystem.flowUsedThisTurn[sourceId] ?? 0;
  return Math.max(0, cap - used);
}

export function getHoseLineLength(line: Pick<HoseLineState, 'path'>): number {
  return Math.max(0, line.path.length - 1);
}

/**
 * Shortest valid grid path for a fire hose from `source` to `target`.
 * Respects walls, closed/locked doors, closed windows, and rubble obstacles.
 * Never blocked by firefighters or decorative props.
 */
export function computeHosePath(
  state: Pick<TacticalGameState, 'width' | 'height' | 'tiles' | 'edges'>,
  source: GridPos,
  target: GridPos,
  maxLength: number = WATER_CONFIG.hoseMaxLengthCells,
): GridPos[] | null {
  if (!inBounds(state, source.x, source.y) || !inBounds(state, target.x, target.y)) {
    return null;
  }
  if (state.tiles[source.y][source.x].rubble) {
    return null;
  }
  if (posEqual(source, target)) {
    return [{ ...source }];
  }

  const startKey = posKey(source);
  const targetKey = posKey(target);
  const visited = new Set<string>([startKey]);
  const parent = new Map<string, GridPos | null>([[startKey, null]]);
  const queue: Array<{ pos: GridPos; steps: number }> = [{ pos: source, steps: 0 }];

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (current.steps >= maxLength) continue;

    for (const dir of CARDINAL_DIRS) {
      const next: GridPos = { x: current.pos.x + dir.x, y: current.pos.y + dir.y };
      if (!inBounds(state, next.x, next.y)) continue;
      const nKey = posKey(next);
      if (visited.has(nKey)) continue;

      const edge = getEdge(state.edges, current.pos, next);
      if (!isEdgePassableForMovement(edge)) continue;

      const nextTile = state.tiles[next.y][next.x];
      if (nextTile.rubble && !posEqual(next, target)) continue;

      visited.add(nKey);
      parent.set(nKey, current.pos);

      if (nKey === targetKey) {
        const path: GridPos[] = [];
        let cursor: GridPos | null = next;
        while (cursor) {
          path.unshift({ ...cursor });
          cursor = parent.get(posKey(cursor)) ?? null;
        }
        return path;
      }

      queue.push({ pos: next, steps: current.steps + 1 });
    }
  }

  return null;
}

/**
 * Validates whether a firefighter's hose line can deliver the requested water & flow.
 */
export function validateHoseWaterDelivery(
  state: TacticalGameState,
  ffId: string,
  litersRequired: number,
  flowDemandLpm: number,
): { ok: true; line: HoseLineState } | { ok: false; reason: string; line?: HoseLineState } {
  const line = getFirefighterHoseLine(state, ffId);
  if (!line) {
    return {
      ok: false,
      reason: 'Nenhuma linha de mangueira conectada! Use "Linha [H]" na viatura ABT ou em um hidrante.',
    };
  }
  if (line.status === 'damaged') {
    return {
      ok: false,
      line,
      reason: line.statusReason ?? 'Linha de mangueira danificada! Restabeleça a conexão com "Linha [H]".',
    };
  }
  if (line.status === 'disconnected') {
    return {
      ok: false,
      line,
      reason: line.statusReason ?? 'Linha de mangueira desconectada! Reconecte à viatura ABT ou a um hidrante.',
    };
  }
  if (line.status === 'no_water') {
    return {
      ok: false,
      line,
      reason: 'Sem água na linha! Reabasteça a viatura ABT em um hidrante ou conecte a mangueira ao hidrante.',
    };
  }

  if (line.sourceKind === 'truck') {
    if (state.waterSystem.truckWaterLiters < litersRequired) {
      return {
        ok: false,
        line,
        reason: `Reservatório da ABT insuficiente (${state.waterSystem.truckWaterLiters}L restantes, requer ${litersRequired}L). Conecte a um hidrante ou reabasteça a viatura!`,
      };
    }
    const remFlow = getSourceRemainingFlow(state, 'truck', TRUCK_SOURCE_ID);
    if (remFlow < flowDemandLpm) {
      return {
        ok: false,
        line,
        reason: `Vazão da bomba ABT esgotada neste turno (${remFlow} L/min disponíveis). Aguarde o próximo turno ou use um hidrante.`,
      };
    }
    return { ok: true, line };
  }

  // Hydrant source
  const hydrant = getHydrantById(state, line.sourceId);
  if (!hydrant || !hydrant.operational || !hydrant.connected) {
    return {
      ok: false,
      line,
      reason: 'Hidrante desconectado ou inoperante! Reconecte a linha a uma fonte ativa.',
    };
  }
  const remFlow = getSourceRemainingFlow(state, 'hydrant', hydrant.id);
  if (remFlow < flowDemandLpm) {
    return {
      ok: false,
      line,
      reason: `Vazão máxima do ${hydrant.name} atingida neste turno (${remFlow}/${hydrant.flowRateLpm} L/min).`,
    };
  }
  return { ok: true, line };
}

/**
 * Consumes water and flow from the active hose line's source on a cloned TacticalGameState.
 * Must only be called AFTER the hose action has been validated to succeed!
 */
export function consumeWaterFromLine(
  next: TacticalGameState,
  lineId: string,
  liters: number,
  flowDemandLpm: number,
): { truckDepleted: boolean; sourceLabel: string } {
  const ws = next.waterSystem;
  const line = ws.hoseLines.find((l) => l.id === lineId);
  if (!line) return { truckDepleted: false, sourceLabel: 'Desconhecida' };

  const sourceLabel = getSourceLabel(next, line.sourceKind, line.sourceId);
  ws.telemetry.totalWaterUsedLiters += liters;
  if (!ws.telemetry.sourcesUsed.includes(sourceLabel)) {
    ws.telemetry.sourcesUsed.push(sourceLabel);
  }
  ws.flowUsedThisTurn[line.sourceId] = (ws.flowUsedThisTurn[line.sourceId] ?? 0) + flowDemandLpm;

  let truckDepleted = false;
  if (line.sourceKind === 'truck') {
    ws.truckWaterLiters = Math.max(0, ws.truckWaterLiters - liters);
    ws.telemetry.truckWaterUsedLiters += liters;
    if (ws.truckWaterLiters === 0) {
      truckDepleted = true;
      for (const l of ws.hoseLines) {
        if (l.sourceKind === 'truck' && l.status === 'connected') {
          l.status = 'no_water';
          l.statusReason = 'Reservatório da viatura ABT esgotado (0 L).';
          ws.telemetry.supplyInterruptions += 1;
        }
      }
    }
  } else {
    ws.telemetry.hydrantWaterUsedLiters += liters;
  }

  return { truckDepleted, sourceLabel };
}

/**
 * Updates a firefighter's hose line path after they move to `newPos`.
 * Respects walls, doors, rubble, and maxLength. If pulled beyond maxLength or cut off,
 * marks the line disconnected with an informative reason.
 */
export function syncHoseLineAfterMove(
  next: TacticalGameState,
  ffId: string,
  newPos: GridPos,
): { note: string; interrupted: boolean } {
  const line = next.waterSystem.hoseLines.find((l) => l.firefighterId === ffId);
  if (!line || line.status === 'disconnected' || line.status === 'damaged') {
    return { note: '', interrupted: false };
  }

  const newPath = computeHosePath(next, line.sourcePos, newPos, line.maxLength);
  if (newPath) {
    line.path = newPath;
    return { note: '', interrupted: false };
  }

  // Could not maintain a valid path within maxLength!
  line.status = 'disconnected';
  line.statusReason = `Linha excedeu o limite de ${line.maxLength} células ou foi bloqueada — reconecte com "Linha [H]".`;
  next.waterSystem.telemetry.supplyInterruptions += 1;
  return {
    note: ` ALERTA: linha de mangueira desconectada (limite de ${line.maxLength} células ou passagem bloqueada).`,
    interrupted: true,
  };
}

/**
 * Checks whether closing a door/window cuts any active hose line.
 * Attempts an alternate valid route within maxLength; otherwise disconnects the line.
 */
export function revalidateHoseLinesAfterEdgeChange(next: TacticalGameState): string[] {
  const alerts: string[] = [];
  for (const line of next.waterSystem.hoseLines) {
    if (line.status !== 'connected' && line.status !== 'no_water') continue;
    const ff = next.firefighters.find((f) => f.id === line.firefighterId);
    if (!ff) continue;
    const rerouted = computeHosePath(next, line.sourcePos, ff.pos, line.maxLength);
    if (rerouted) {
      line.path = rerouted;
    } else {
      line.status = 'disconnected';
      line.statusReason = 'Passagem fechada interrompeu o traçado da linha de mangueira.';
      next.waterSystem.telemetry.supplyInterruptions += 1;
      alerts.push(`${ff.callsign}: linha de mangueira interrompida pelo fechamento da passagem!`);
    }
  }
  return alerts;
}

/**
 * End-of-turn water system update:
 * - Resets per-turn pump/hydrant flow counters.
 * - Auto-refills ABT reservoir if a connected hydrant is supplying the truck.
 * - Checks active hose paths for extreme fire (Nv.3) or rubble damage.
 */
export function simulateWaterSystemTurn(
  state: TacticalGameState,
): { state: TacticalGameState; events: TurnEvent[] } {
  const ws = cloneWaterSystem(state.waterSystem);
  const events: TurnEvent[] = [];
  let evCounter = 0;

  // Reset turn flow allowance
  ws.flowUsedThisTurn = {};

  // Auto-refill ABT truck from any hydrant actively supplying it (verify unobstructed supply route first!)
  const supplyingHydrant = ws.hydrants.find((h) => h.connected && h.supplyingTruck && h.operational);
  if (supplyingHydrant) {
    if (!canHydrantSupplyTruck(state, supplyingHydrant)) {
      supplyingHydrant.supplyingTruck = false;
      ws.telemetry.supplyInterruptions += 1;
      events.push({
        id: `supply_disc_${state.turn}_${++evCounter}`,
        kind: 'hose_disconnected',
        pos: { ...supplyingHydrant.pos },
        label: 'Adutora interrompida!',
        detail: `Linha adutora entre ${supplyingHydrant.name} e a ABT-04 foi bloqueada ou desconectada — restabeleça o abastecimento.`,
        severity: 'warning',
      });
    } else if (ws.truckWaterLiters < ws.truckMaxWaterLiters) {
      const prevWater = ws.truckWaterLiters;
      ws.truckWaterLiters = Math.min(
        ws.truckMaxWaterLiters,
        ws.truckWaterLiters + WATER_CONFIG.hydrantAutoRefillPerTurnLiters,
      );
      const added = ws.truckWaterLiters - prevWater;
      if (added > 0) {
        ws.telemetry.refillsCount += 1;
        if (!ws.telemetry.sourcesUsed.includes(supplyingHydrant.name)) {
          ws.telemetry.sourcesUsed.push(supplyingHydrant.name);
        }
        events.push({
          id: `water_refill_${state.turn}_${++evCounter}`,
          kind: 'water_refill',
          pos: { ...ws.truckPos },
          label: `+${added}L ABT`,
          detail: `${supplyingHydrant.name} reabasteceu a viatura ABT (${ws.truckWaterLiters}/${ws.truckMaxWaterLiters} L).`,
          severity: 'info',
        });
      }
    }
  }

  // Check active and dry (no_water) hose lines for fire Nv.3 / rubble damage or severed passages BEFORE restoring dry lines
  for (const line of ws.hoseLines) {
    if (line.status !== 'connected' && line.status !== 'no_water') continue;
    const ff = state.firefighters.find((f) => f.id === line.firefighterId);

    let damagedAt: GridPos | null = null;
    let damageCause: 'rubble' | 'fire' | null = null;
    let edgeBlocked = false;

    for (let i = 1; i < line.path.length; i++) {
      const prevP = line.path[i - 1];
      const p = line.path[i];
      const edge = getEdge(state.edges, prevP, p);
      if (!isEdgePassableForMovement(edge)) {
        edgeBlocked = true;
      }
      const tile = state.tiles[p.y][p.x];
      // Intermediate tiles (and firefighter endpoint if collapse hits directly) sever the line
      if (tile.rubble) {
        damagedAt = p;
        damageCause = 'rubble';
        break;
      }
      if (i < line.path.length - 1 && tile.fire >= 3) {
        damagedAt = p;
        damageCause = 'fire';
        break;
      }
    }

    if (damagedAt) {
      line.status = 'damaged';
      line.statusReason =
        damageCause === 'rubble'
          ? 'Mangueira rompida por escombros de desabamento no trajeto.'
          : 'Mangueira danificada por calor intenso (Nv.3) no trajeto.';
      ws.telemetry.supplyInterruptions += 1;
      events.push({
        id: `hose_dmg_${state.turn}_${++evCounter}`,
        kind: 'hose_damaged',
        pos: { ...damagedAt },
        label: 'Linha danificada!',
        detail:
          damageCause === 'rubble'
            ? `Mangueira de ${ff?.callsign ?? 'bombeiro'} foi rompida por escombros — reconecte com "Linha [H]".`
            : `Mangueira de ${ff?.callsign ?? 'bombeiro'} rompeu por calor intenso (Nv.3) — restabeleça com "Linha [H]".`,
        severity: 'critical',
      });
    } else if (edgeBlocked && ff) {
      const rerouted = computeHosePath(state, line.sourcePos, ff.pos, line.maxLength);
      if (rerouted) {
        line.path = rerouted;
      } else {
        line.status = 'disconnected';
        line.statusReason = 'Passagem bloqueada interrompeu o traçado da linha de mangueira.';
        ws.telemetry.supplyInterruptions += 1;
        events.push({
          id: `hose_disc_${state.turn}_${++evCounter}`,
          kind: 'hose_disconnected',
          pos: { ...ff.pos },
          label: 'Linha interrompida!',
          detail: `Mangueira de ${ff.callsign} perdeu passagem contínua — reconecte com "Linha [H]".`,
          severity: 'warning',
        });
      }
    }
  }

  // Restore intact truck lines that were waiting on an empty tank once ABT has water again
  if (ws.truckWaterLiters > 0) {
    for (const line of ws.hoseLines) {
      if (line.sourceKind === 'truck' && line.status === 'no_water') {
        line.status = 'connected';
        line.statusReason = undefined;
      }
    }
  }

  return {
    state: {
      ...state,
      waterSystem: ws,
    },
    events,
  };
}

export function canHydrantSupplyTruck(
  state: Pick<TacticalGameState, 'width' | 'height' | 'tiles' | 'edges' | 'waterSystem'>,
  hydrant: HydrantState,
): boolean {
  if (!hydrant.operational) return false;
  if (manhattan(hydrant.pos, state.waterSystem.truckPos) <= WATER_CONFIG.supplyLineMaxLengthCells) {
    const p = computeHosePath(
      state,
      hydrant.pos,
      state.waterSystem.truckPos,
      WATER_CONFIG.supplyLineMaxLengthCells,
    );
    return p !== null;
  }
  return false;
}
