import {
  CARDINAL_DIRS,
  computeReachableTiles,
  edgeKey,
  getEdge,
  getFirefighterAt,
  hasClearLine,
  inBounds,
  isResupplyTile,
  isSafeZoneTile,
  manhattan,
  posEqual,
  posKey,
} from './map';
import { createEmptyActionMetrics } from './classes';
import {
  computeFirefighterMaxAp,
  computeFirefighterOperationalCondition,
  deriveTriagePriority,
  deriveVictimClinicalCondition,
  FF_CONDITION_LABEL,
  getVictimMobilityMode,
  TRIAGE_PRIORITY_SHORT,
  VICTIM_BEHAVIOR_LABEL,
  VICTIM_CLINICAL_LABEL,
} from './humanFactors';
import { createReinforcementFirefighter } from './missions';
import { appendTimelineEntry, syncOrdersAndRadioAfterAction } from './command';
import { pushRadioMessage, pushTraceDecision } from './operations';
import { classifyTileFire, FOAM_CONFIG } from './tacticalDepth';
import {
  ActionMode,
  ActionResult,
  EquipmentKind,
  Firefighter,
  FirefighterActionMetrics,
  GridPos,
  HoseLineState,
  TacticalGameState,
  Tile,
  WaterSourceKind,
} from './types';
import { recomputeVisibility } from './visibility';
import {
  canHydrantSupplyTruck,
  cloneWaterSystem,
  computeHosePath,
  consumeWaterFromLine,
  getFirefighterHoseLine,
  getHoseLineLength,
  getHydrantAt,
  getHydrantById,
  getSourceLabel,
  isTruckAnchorTile,
  revalidateHoseLinesAfterEdgeChange,
  syncHoseLineAfterMove,
  TRUCK_SOURCE_ID,
  validateHoseWaterDelivery,
  WATER_CONFIG,
} from './water';

function ensureMetrics(ff: Firefighter): FirefighterActionMetrics {
  if (!ff.actionMetrics) {
    ff.actionMetrics = createEmptyActionMetrics();
  }
  return ff.actionMetrics;
}

function cloneStateForAction(state: TacticalGameState): TacticalGameState {
  return {
    ...state,
    tiles: state.tiles.map((row) => row.map((t) => ({ ...t }))),
    edges: Object.fromEntries(
      Object.entries(state.edges).map(([k, v]) => [k, { ...v, a: { ...v.a }, b: { ...v.b } }]),
    ),
    firefighters: state.firefighters.map((ff) => ({
      ...ff,
      pos: { ...ff.pos },
      perks: ff.perks ? [...ff.perks] : [],
      equipment: ff.equipment.map((e) => ({ ...e })),
      actionMetrics: ff.actionMetrics ? { ...ff.actionMetrics } : createEmptyActionMetrics(),
    })),
    pois: state.pois.map((p) => ({ ...p, pos: { ...p.pos } })),
    surprisesDiscovered: state.surprisesDiscovered ? [...state.surprisesDiscovered] : [],
    actionLog: [...state.actionLog],
    waterSystem: cloneWaterSystem(state.waterSystem),
  };
}

function appendLog(state: TacticalGameState, entry: string): void {
  state.actionLog = [entry, ...state.actionLog].slice(0, 14);
}

export function getSelectedFirefighter(state: TacticalGameState): Firefighter | undefined {
  return state.firefighters.find((ff) => ff.id === state.selectedFirefighterId);
}

export function hasEquipment(ff: Firefighter, kind: EquipmentKind): boolean {
  return ff.equipment.some((e) => e.kind === kind && (e.charges === undefined || e.charges > 0));
}

export function getBreachCost(ff: Firefighter): number {
  if (ff.specialty === 'breaching' || ff.perks?.includes('tech_forced_entry')) return 1;
  if (hasEquipment(ff, 'axe') || hasEquipment(ff, 'halligan')) return 1;
  return 2;
}

export function getHoseRange(ff: Firefighter): number {
  return ff.perks?.includes('comb_jet_control') ? 3 : 2;
}

export function getIsolateRange(ff: Firefighter): number {
  return ff.perks?.includes('haz_containment') ? 2 : 1;
}

function fail(state: TacticalGameState, message: string): ActionResult {
  return { state, ok: false, message, sound: 'error' };
}

/**
 * Computes valid target grid positions for the currently active action mode so the map UI
 * can highlight legal tactical targets unambiguously.
 */
export function getValidTargetsForMode(state: TacticalGameState, ff: Firefighter, mode: ActionMode): GridPos[] {
  const targets: GridPos[] = [];

  if (mode === 'truck_pos') {
    for (let y = 2; y <= Math.min(6, state.height - 2); y++) {
      const p = { x: 0, y };
      if (!getFirefighterAt(state, p)) {
        targets.push(p);
      }
    }
    return targets;
  }

  if (ff.status === 'incapacitated' || ff.ap <= 0) return [];

  if (mode === 'move') {
    const reachable = computeReachableTiles(state, ff);
    for (const node of reachable.values()) {
      targets.push(node.pos);
    }
    return targets;
  }

  if (mode === 'hose_line') {
    if (ff.ap < 1) return [];
    const carriesHose = hasEquipment(ff, 'hose');
    const activeLine = getFirefighterHoseLine(state, ff.id);
    let anySourceReachable = false;
    if (carriesHose) {
      const pathFromTruck = computeHosePath(
        state,
        state.waterSystem.truckPos,
        ff.pos,
        WATER_CONFIG.hoseMaxLengthCells,
      );
      if (pathFromTruck) {
        anySourceReachable = true;
        const tp = state.waterSystem.truckPos;
        for (let dy = -1; dy <= 1; dy++) {
          const ty = tp.y + dy;
          if (inBounds(state, tp.x, ty)) {
            targets.push({ x: tp.x, y: ty });
          }
        }
      }
    }
    for (const h of state.waterSystem.hydrants) {
      if (!h.operational) continue;
      const adjacent = manhattan(ff.pos, h.pos) <= 1;
      const canConnect = !h.connected && adjacent;
      const canAttachHose =
        h.connected &&
        carriesHose &&
        computeHosePath(state, h.pos, ff.pos, WATER_CONFIG.hoseMaxLengthCells) !== null;
      if (canAttachHose) anySourceReachable = true;
      const canRefill =
        h.connected &&
        adjacent &&
        canHydrantSupplyTruck(state, h) &&
        (!h.supplyingTruck || state.waterSystem.truckWaterLiters < state.waterSystem.truckMaxWaterLiters);
      if (canConnect || canAttachHose || canRefill) {
        targets.push({ ...h.pos });
      }
    }
    // Highlight the firefighter's own cell when a source is reachable and they need a connection/reconnection
    if (carriesHose && anySourceReachable && (!activeLine || activeLine.status !== 'connected')) {
      if (!targets.some((t) => posEqual(t, ff.pos))) {
        targets.push({ ...ff.pos });
      }
    }
    return targets;
  }

  if (mode === 'hose') {
    if (!hasEquipment(ff, 'hose') || ff.ap < 1) return [];
    const delivery = validateHoseWaterDelivery(
      state,
      ff.id,
      WATER_CONFIG.hoseAttackWaterLiters,
      WATER_CONFIG.hoseAttackFlowDemandLpm,
    );
    if (!delivery.ok) return [];
    const maxR = getHoseRange(ff);
    for (let y = 0; y < state.height; y++) {
      for (let x = 0; x < state.width; x++) {
        const p = { x, y };
        const d = manhattan(ff.pos, p);
        if (d > maxR) continue;
        const t = state.tiles[y][x];
        if (t.fire === 0 && !t.ember) continue;
        if (hasClearLine(state, ff.pos, p, maxR, 'water')) {
          targets.push(p);
        }
      }
    }
    return targets;
  }

  if (mode === 'foam') {
    const foamLeft = state.waterSystem.foamLiters ?? FOAM_CONFIG.defaultTankLiters;
    if (ff.ap < 1 || foamLeft < FOAM_CONFIG.dischargeLiters) return [];
    const maxR = hasEquipment(ff, 'hose') ? getHoseRange(ff) : 1;
    for (let y = 0; y < state.height; y++) {
      for (let x = 0; x < state.width; x++) {
        const p = { x, y };
        if (manhattan(ff.pos, p) > maxR) continue;
        const t = state.tiles[y][x];
        const hasTargetableHazard = t.fire > 0 || t.ember || t.hazardFuel || (t.gas ?? 0) > 0;
        if (!hasTargetableHazard) continue;
        if (hasClearLine(state, ff.pos, p, maxR, 'water')) {
          targets.push(p);
        }
      }
    }
    return targets;
  }

  if (mode === 'ladder') {
    if (ff.ap < 1) return [];
    const ladderPos = state.mission.ladderAccessPos;
    const truckPos = state.waterSystem.truckPos;
    if (state.mission.hasSecondFloor && ladderPos) {
      const ffFloor = state.tiles[ff.pos.y][ff.pos.x].floor ?? 1;
      const canAscendFromGround =
        ffFloor !== 2 &&
        (manhattan(ff.pos, truckPos) <= 2 ||
          isSafeZoneTile(state, ff.pos) ||
          manhattan(ff.pos, ladderPos) === 1);
      const onLadderBalcony = ffFloor === 2 && manhattan(ff.pos, ladderPos) <= 1;
      if (canAscendFromGround && !getFirefighterAt(state, ladderPos)) {
        targets.push({ ...ladderPos });
      }
      if (onLadderBalcony) {
        // Allow descending safely back beside the ABT truck or onto ground floor adjacent to ladder
        const landing = { x: Math.min(state.width - 1, truckPos.x + 1), y: truckPos.y };
        if (!getFirefighterAt(state, landing)) {
          targets.push(landing);
        } else {
          for (const sz of state.mission.safeZoneTiles) {
            if (!getFirefighterAt(state, sz)) {
              targets.push({ ...sz });
              break;
            }
          }
        }
        for (const dir of CARDINAL_DIRS) {
          const gp = { x: ladderPos.x + dir.x, y: ladderPos.y + dir.y };
          if (!inBounds(state, gp.x, gp.y)) continue;
          const gt = state.tiles[gp.y][gp.x];
          if ((gt.floor ?? 1) !== 2 && !getFirefighterAt(state, gp) && !targets.some((t) => posEqual(t, gp))) {
            targets.push(gp);
          }
        }
      }
    }
    // Also allow using the ABT ladder on any adjacent exterior window (opens/vents exterior access)
    for (const dir of CARDINAL_DIRS) {
      const p = { x: ff.pos.x + dir.x, y: ff.pos.y + dir.y };
      if (!inBounds(state, p.x, p.y)) continue;
      const edge = getEdge(state.edges, ff.pos, p);
      if (edge?.kind === 'window' && edge.isExterior && edge.windowState === 'closed') {
        if (!targets.some((t) => posEqual(t, p))) targets.push(p);
      }
    }
    return targets;
  }

  if (mode === 'extinguisher') {
    if (!hasEquipment(ff, 'extinguisher') || ff.ap < 1) return [];
    for (let y = 0; y < state.height; y++) {
      for (let x = 0; x < state.width; x++) {
        const p = { x, y };
        const d = manhattan(ff.pos, p);
        if (d > 1) continue;
        const t = state.tiles[y][x];
        if (t.fire === 0 && !t.ember) continue;
        if (hasClearLine(state, ff.pos, p, 1, 'water')) {
          targets.push(p);
        }
      }
    }
    return targets;
  }

  if (mode === 'protect') {
    const hasHose = hasEquipment(ff, 'hose');
    const hasExt = hasEquipment(ff, 'extinguisher');
    if ((!hasHose && !hasExt) || ff.ap < 1) return [];
    const hoseReady =
      hasHose &&
      validateHoseWaterDelivery(
        state,
        ff.id,
        WATER_CONFIG.hoseProtectWaterLiters,
        WATER_CONFIG.hoseProtectFlowDemandLpm,
      ).ok;
    if (!hoseReady && !hasExt) return [];
    const maxR = hoseReady ? getHoseRange(ff) : 1;
    for (let y = 0; y < state.height; y++) {
      for (let x = 0; x < state.width; x++) {
        const p = { x, y };
        const d = manhattan(ff.pos, p);
        if (d > maxR) continue;
        const t = state.tiles[y][x];
        if (t.roomType === 'exterior' || t.roomType === 'safe_zone') continue;
        if (hasClearLine(state, ff.pos, p, maxR, 'water')) {
          targets.push(p);
        }
      }
    }
    return targets;
  }

  if (mode === 'isolate') {
    if (ff.ap < 1) return [];
    const maxR = getIsolateRange(ff);
    for (let y = 0; y < state.height; y++) {
      for (let x = 0; x < state.width; x++) {
        const p = { x, y };
        if (manhattan(ff.pos, p) > maxR) continue;
        const t = state.tiles[y][x];
        const canIsolate =
          (t.electricalPanel && !t.electricalShutoff) ||
          (t.gasValve && !t.gasValveClosed) ||
          (t.hazardFuel && t.fire === 0);
        if (canIsolate && hasClearLine(state, ff.pos, p, maxR, 'water')) {
          targets.push(p);
        }
      }
    }
    return targets;
  }

  if (mode === 'door') {
    if (ff.ap < 1) return [];
    for (const dir of CARDINAL_DIRS) {
      const p = { x: ff.pos.x + dir.x, y: ff.pos.y + dir.y };
      if (!inBounds(state, p.x, p.y)) continue;
      const edge = getEdge(state.edges, ff.pos, p);
      if (edge?.kind === 'door' && (edge.doorState === 'closed' || edge.doorState === 'open')) {
        targets.push(p);
      } else if (edge?.kind === 'window' && (edge.windowState === 'closed' || edge.windowState === 'open')) {
        targets.push(p);
      }
    }
    return targets;
  }

  if (mode === 'breach') {
    const cost = getBreachCost(ff);
    if (ff.ap < cost) return [];
    const canBreachWalls =
      hasEquipment(ff, 'axe') ||
      ff.specialty === 'breaching' ||
      Boolean(ff.perks?.includes('tech_forced_entry'));
    for (const dir of CARDINAL_DIRS) {
      const p = { x: ff.pos.x + dir.x, y: ff.pos.y + dir.y };
      if (!inBounds(state, p.x, p.y)) continue;
      const edge = getEdge(state.edges, ff.pos, p);
      const tile = state.tiles[p.y][p.x];
      const canBreachEdge =
        (edge?.kind === 'door' && (edge.doorState === 'locked' || edge.doorState === 'closed')) ||
        (edge?.kind === 'window' && edge.windowState === 'closed') ||
        (edge?.kind === 'wall' && !edge.isExterior && edge.wallDamage < 2 && canBreachWalls);
      const canClearRubble = tile.rubble && (!edge || edge.kind === 'open' || edge.doorState === 'open' || edge.doorState === 'breached');
      const hasTrappedVictim = state.pois.some(
        (poi) =>
          poi.kind === 'victim' &&
          poi.revealed &&
          !poi.rescued &&
          !poi.lost &&
          (poi.trappedInRubble || poi.behaviorState === 'trapped') &&
          posEqual(poi.pos, p) &&
          (!edge || edge.kind === 'open' || edge.doorState === 'open' || edge.doorState === 'breached'),
      );
      if (canBreachEdge || canClearRubble || hasTrappedVictim) {
        targets.push(p);
      }
    }
    // Also allow clearing rubble or extricating trapped victim on own tile if any
    const trappedHere = state.pois.some(
      (poi) =>
        poi.kind === 'victim' &&
        poi.revealed &&
        !poi.rescued &&
        !poi.lost &&
        (poi.trappedInRubble || poi.behaviorState === 'trapped') &&
        posEqual(poi.pos, ff.pos),
    );
    if (state.tiles[ff.pos.y][ff.pos.x].rubble || trappedHere) {
      targets.push({ ...ff.pos });
    }
    return targets;
  }

  if (mode === 'inspect') {
    if (ff.ap < 1) return [];
    for (const poi of state.pois) {
      if (poi.revealed || poi.rescued || poi.lost) continue;
      if (manhattan(ff.pos, poi.pos) <= 1 && hasClearLine(state, ff.pos, poi.pos, 1, 'water')) {
        targets.push({ ...poi.pos });
      }
    }
    // Also allow inspecting adjacent unexplored/smoked rooms through an open tile
    for (const dir of CARDINAL_DIRS) {
      const p = { x: ff.pos.x + dir.x, y: ff.pos.y + dir.y };
      if (!inBounds(state, p.x, p.y)) continue;
      const t = state.tiles[p.y][p.x];
      if (!t.explored || t.smoke >= 2) {
        if (!targets.some((q) => posEqual(q, p))) targets.push(p);
      }
    }
    return targets;
  }

  if (mode === 'thermal') {
    if (!hasEquipment(ff, 'thermal_camera') || ff.ap < 1) return [];
    targets.push({ ...ff.pos });
    for (const dir of CARDINAL_DIRS) {
      const p = { x: ff.pos.x + dir.x, y: ff.pos.y + dir.y };
      if (inBounds(state, p.x, p.y)) targets.push(p);
    }
    return targets;
  }

  if (mode === 'first_aid') {
    if (ff.ap < 1) return [];
    // Victims within 1 tile
    for (const poi of state.pois) {
      if (poi.kind === 'victim' && poi.revealed && !poi.rescued && !poi.lost && !poi.carriedBy) {
        if (manhattan(ff.pos, poi.pos) <= 1) targets.push({ ...poi.pos });
      }
    }
    // Injured or incapacitated firefighters within 1 tile
    for (const other of state.firefighters) {
      if (other.id === ff.id) continue;
      if ((other.status === 'injured' || other.status === 'incapacitated' || other.health < 90) && manhattan(ff.pos, other.pos) <= 1) {
        if (!targets.some((q) => posEqual(q, other.pos))) targets.push({ ...other.pos });
      }
    }
    return targets;
  }

  if (mode === 'carry') {
    if (ff.ap < 1) return [];
    if (ff.carryingId || ff.escortingVictimId) {
      // Can drop / conclude escort on own tile
      targets.push({ ...ff.pos });
      return targets;
    }
    for (const poi of state.pois) {
      if (
        poi.kind === 'victim' &&
        poi.revealed &&
        !poi.rescued &&
        !poi.lost &&
        !poi.carriedBy &&
        !poi.escortedBy
      ) {
        if (manhattan(ff.pos, poi.pos) <= 1 && hasClearLine(state, ff.pos, poi.pos, 1, 'water')) {
          targets.push({ ...poi.pos });
        }
      }
    }
    for (const other of state.firefighters) {
      if (other.id !== ff.id && other.status === 'incapacitated' && manhattan(ff.pos, other.pos) <= 1) {
        if (!targets.some((q) => posEqual(q, other.pos))) targets.push({ ...other.pos });
      }
    }
    return targets;
  }

  if (mode === 'trade') {
    if (ff.ap < 1) return [];
    for (const other of state.firefighters) {
      if (other.id !== ff.id && other.status !== 'incapacitated' && manhattan(ff.pos, other.pos) <= 1) {
        targets.push({ ...other.pos });
      }
    }
    return targets;
  }

  if (mode === 'support') {
    if (ff.ap < 1 || ff.usedSupportThisTurn) return [];
    for (const other of state.firefighters) {
      if (other.id !== ff.id && other.status !== 'incapacitated' && manhattan(ff.pos, other.pos) <= 3) {
        targets.push({ ...other.pos });
      }
    }
    return targets;
  }

  return targets;
}

export function performMove(state: TacticalGameState, ffId: string, dest: GridPos): ActionResult {
  const ff = state.firefighters.find((f) => f.id === ffId);
  if (!ff) return fail(state, 'Bombeiro não encontrado.');
  if (ff.status === 'incapacitated') return fail(state, `${ff.name} está incapacitado.`);

  const reachable = computeReachableTiles(state, ff);
  const node = reachable.get(posKey(dest));
  if (!node) {
    return fail(state, 'Destino fora de alcance ou bloqueado por porta fechada, fogo intenso ou escombros.');
  }

  const next = cloneStateForAction(state);
  const nextFf = next.firefighters.find((f) => f.id === ffId)!;
  const prevPos = { ...nextFf.pos };
  nextFf.pos = { ...dest };
  nextFf.ap = Math.max(0, nextFf.ap - node.cost);

  // Move carried victim/firefighter OR escorted walking victim along with rescuer
  let rescueMsg = '';
  if (nextFf.carryingId && nextFf.carryingKind === 'victim') {
    const victim = next.pois.find((p) => p.id === nextFf.carryingId);
    if (victim) {
      victim.pos = { ...dest };
      victim.abandonedInHazard = false;
      // Automatic rescue when stepping into Safe Zone / Ponto de Triagem!
      if (isSafeZoneTile(next, dest)) {
        victim.rescued = true;
        victim.carriedBy = null;
        victim.referredForCare = true;
        if (next.operations?.ambulanceActive) {
          victim.stabilized = true;
          victim.bleeding = false;
          victim.hemorrhageControlled = true;
        }
        nextFf.carryingId = null;
        nextFf.carryingKind = null;
        nextFf.carryTurns = 0;
        ensureMetrics(nextFf).victimsRescued += 1;
        rescueMsg = next.operations?.ambulanceActive
          ? ` ${victim.name} entregue diretamente à Ambulância USA/SAMU na Zona Segura e estabilizada!`
          : ` ${victim.name} entregue no Ponto de Triagem (Zona Segura) e encaminhada para atendimento médico!`;
        if (next.operations) {
          const traceMsg = `${nextFf.callsign}: ${rescueMsg.trim()}`;
          next.operations = pushTraceDecision(next.operations, next.turn, 'tatica', traceMsg);
          next.operations = pushRadioMessage(next.operations, next.turn, 'guarnicao', nextFf.callsign, traceMsg, 'info', dest);
        }
      }
    }
  } else if (nextFf.carryingId && nextFf.carryingKind === 'firefighter') {
    const downed = next.firefighters.find((f) => f.id === nextFf.carryingId);
    if (downed) {
      downed.pos = { ...dest };
      if (isSafeZoneTile(next, dest)) {
        downed.health = Math.max(downed.health, 40);
        downed.status = 'injured';
        downed.operationalCondition = computeFirefighterOperationalCondition(downed);
        downed.maxAp = 3;
        nextFf.carryingId = null;
        nextFf.carryingKind = null;
        nextFf.carryTurns = 0;
        ensureMetrics(nextFf).victimsRescued += 1;
        rescueMsg = ` ${downed.name} retirado para a Zona Segura e estabilizado!`;
      }
    }
  } else if (nextFf.escortingVictimId) {
    const escorted = next.pois.find((p) => p.id === nextFf.escortingVictimId);
    if (escorted && !escorted.rescued && !escorted.lost) {
      escorted.abandonedInHazard = false;
      if (isSafeZoneTile(next, dest)) {
        escorted.pos = { ...dest };
        escorted.rescued = true;
        escorted.escortedBy = null;
        const cond = deriveVictimClinicalCondition(escorted);
        escorted.referredForCare =
          cond !== 'estavel' ||
          Boolean(escorted.wounded) ||
          Boolean(escorted.bleeding) ||
          (escorted.smokeExposure ?? 0) >= 20;
        if (next.operations?.ambulanceActive) {
          escorted.stabilized = true;
          escorted.bleeding = false;
          escorted.hemorrhageControlled = true;
          escorted.referredForCare = true;
        }
        nextFf.escortingVictimId = null;
        ensureMetrics(nextFf).victimsRescued += 1;
        rescueMsg = next.operations?.ambulanceActive
          ? ` ${escorted.name} conduzida à Ambulância USA/SAMU na Zona Segura e estabilizada!`
          : escorted.referredForCare
            ? ` ${escorted.name} conduzida à Zona Segura e encaminhada para triagem médica!`
            : ` ${escorted.name} conduzida em segurança ao Ponto de Encontro!`;
        if (next.operations) {
          const traceMsg = `${nextFf.callsign}: ${rescueMsg.trim()}`;
          next.operations = pushTraceDecision(next.operations, next.turn, 'tatica', traceMsg);
          next.operations = pushRadioMessage(next.operations, next.turn, 'guarnicao', nextFf.callsign, traceMsg, 'info', dest);
        }
      } else {
        // Escorted civilian follows closely one step behind (or shares tile if previous tile has active fire)
        const followPos =
          node.path.length >= 2
            ? node.path[node.path.length - 2]
            : prevPos;
        const followTile = next.tiles[followPos.y][followPos.x];
        escorted.pos = followTile.fire >= 2 ? { ...dest } : { ...followPos };
      }
    }
  }

  // Auto-reveal unrevealed POI on the tile stepped into if visibility allows (not blackout smoke)
  const destTile = next.tiles[dest.y][dest.x];
  if (destTile.smoke < 3) {
    const poiHere = next.pois.find((p) => !p.revealed && !p.rescued && !p.lost && posEqual(p.pos, dest));
    if (poiHere) {
      poiHere.revealed = true;
      if (poiHere.kind === 'victim') {
        ensureMetrics(nextFf).victimsLocated += 1;
        const behaviorLabel = poiHere.behaviorState
          ? VICTIM_BEHAVIOR_LABEL[poiHere.behaviorState]
          : 'Observada';
        const condLabel = VICTIM_CLINICAL_LABEL[deriveVictimClinicalCondition(poiHere)];
        rescueMsg += ` Vítima localizada: ${poiHere.name} (${behaviorLabel} · condição aparente: ${condLabel}).`;
      } else {
        rescueMsg += ` Alarme falso verificado (${poiHere.name}).`;
      }
    }
  }

  // Sync active hose line path with firefighter's new position
  const hoseSync = syncHoseLineAfterMove(next, ffId, dest);

  const room = next.mission.rooms.find((r) => r.id === destTile.roomId);
  const msg = `${nextFf.callsign} deslocou-se para ${room?.name ?? 'área'} (-${node.cost} PA).${rescueMsg}${hoseSync.note}`;
  appendLog(next, msg);
  const withVis = syncOrdersAndRadioAfterAction(state, recomputeVisibility(next), ffId, 'move', dest);
  return {
    state: withVis,
    ok: true,
    message: msg,
    sound: hoseSync.interrupted ? 'alarm' : rescueMsg.includes('segurança') ? 'rescue' : 'step',
    fxPos: dest,
  };
}

export function performFightFire(
  state: TacticalGameState,
  ffId: string,
  target: GridPos,
  tool: 'hose' | 'extinguisher',
): ActionResult {
  const ff = state.firefighters.find((f) => f.id === ffId);
  if (!ff) return fail(state, 'Bombeiro não encontrado.');
  if (ff.status === 'incapacitated') return fail(state, `${ff.name} está incapacitado.`);
  if (ff.ap < 1) return fail(state, 'Pontos de ação insuficientes.');

  const maxRange = tool === 'hose' ? getHoseRange(ff) : 1;
  const item = ff.equipment.find((e) => e.kind === tool && (e.charges === undefined || e.charges > 0));
  if (!item) {
    return fail(
      state,
      tool === 'hose'
        ? `${ff.callsign} não está equipado com mangueira.`
        : `${ff.callsign} está sem cargas no extintor portátil.`,
    );
  }

  let activeHoseLineId: string | null = null;
  if (tool === 'hose') {
    const waterCheck = validateHoseWaterDelivery(
      state,
      ffId,
      WATER_CONFIG.hoseAttackWaterLiters,
      WATER_CONFIG.hoseAttackFlowDemandLpm,
    );
    if (!waterCheck.ok) {
      return fail(state, waterCheck.reason);
    }
    activeHoseLineId = waterCheck.line.id;
  }

  if (!inBounds(state, target.x, target.y)) return fail(state, 'Alvo inválido.');
  if (!hasClearLine(state, ff.pos, target, maxRange, 'water')) {
    return fail(state, 'Sem linha de combate livre até esse foco (abra a porta ou aproxime-se).');
  }

  const tile = state.tiles[target.y][target.x];
  if (tile.fire === 0 && !tile.ember) {
    return fail(state, 'Não há chamas ou foco de reignição nessa célula.');
  }

  const next = cloneStateForAction(state);
  const nextFf = next.firefighters.find((f) => f.id === ffId)!;
  const nextItem = nextFf.equipment.find((e) => e.id === item.id)!;
  const nextTile = next.tiles[target.y][target.x];
  const metrics = ensureMetrics(nextFf);

  nextFf.ap -= 1;
  if (nextItem.charges !== undefined) {
    nextItem.charges = Math.max(0, nextItem.charges - 1);
  }

  let waterNote = '';
  let truckDepleted = false;
  if (tool === 'hose' && activeHoseLineId) {
    const used = consumeWaterFromLine(
      next,
      activeHoseLineId,
      WATER_CONFIG.hoseAttackWaterLiters,
      WATER_CONFIG.hoseAttackFlowDemandLpm,
    );
    truckDepleted = used.truckDepleted;
    waterNote = ` [-${WATER_CONFIG.hoseAttackWaterLiters} L · ${used.sourceLabel}]`;
    if (truckDepleted) {
      waterNote += ' ALERTA: Reservatório da ABT esgotado (0 L)! Conecte a um hidrante ou reabasteça.';
      if (next.operations) {
        const depLine = `Turno ${String(next.turn).padStart(2, '0')}: Água da ABT esgotada — Reservatório chegou a 0 L durante combate com mangueira.`;
        if (!next.operations.scenarioChanges.includes(depLine)) {
          next.operations.scenarioChanges = [...next.operations.scenarioChanges, depLine];
        }
        next.operations = pushRadioMessage(
          next.operations,
          next.turn,
          'cenario',
          'Logística · ABT Sem Água',
          'Reservatório da ABT-04 chegou a 0 L! Estabeleça linha em hidrante ou solicite Caminhão-Pipa.',
          'critical',
          next.waterSystem.truckPos,
        );
      }
    }
  }

  // Firefighter specialty & veteran perk give stronger suppression power
  const perkBonus = nextFf.perks?.includes('veteran_hose') ? 1 : 0;
  const power =
    (tool === 'hose'
      ? nextFf.specialty === 'firefighting'
        ? 3
        : 2
      : 2) + perkBonus;

  const hasShockImmunity =
    Boolean(nextFf.perks?.includes('risk_sense')) ||
    nextFf.specialty === 'hazmat' ||
    Boolean(nextFf.perks?.includes('haz_suit_shield'));

  let shockNote = '';
  if (tool === 'hose' && nextTile.electrified && !hasShockImmunity) {
    nextFf.health = Math.max(5, nextFf.health - 12);
    shockNote = ' ATENÇÃO: água em área energizada causou choque (-12 HP)!';
  }

  const hasOverhaul = Boolean(nextFf.perks?.includes('comb_overhaul'));
  const hasJetControl = Boolean(nextFf.perks?.includes('comb_jet_control'));

  let msg: string;
  if (nextTile.fire > 0) {
    const prevLevel = nextTile.fire;
    nextTile.fire = Math.max(0, nextTile.fire - power);
    metrics.firesReduced += 1;
    if (hasOverhaul) {
      nextFf.heat = Math.max(0, nextFf.heat - 10);
    }
    if (nextTile.fire === 0) {
      const leavesResidualEmber =
        !hasOverhaul &&
        ((tool === 'hose' && prevLevel >= 3 && nextFf.specialty !== 'firefighting') ||
          (tool === 'extinguisher' && prevLevel >= 3));
      nextTile.ember = leavesResidualEmber;
      if (!leavesResidualEmber) {
        const coolDuration = tool === 'hose' ? 2 : 1;
        nextTile.cooledTurns = Math.max(nextTile.cooledTurns ?? 0, coolDuration);
      }
      nextTile.smoke = Math.max(0, nextTile.smoke - (hasJetControl ? 2 : 1));
      if (hasJetControl) {
        for (const dir of CARDINAL_DIRS) {
          const ax = target.x + dir.x;
          const ay = target.y + dir.y;
          if (inBounds(next, ax, ay) && next.tiles[ay][ax].smoke > 0) {
            next.tiles[ay][ax].smoke = Math.max(0, next.tiles[ay][ax].smoke - 1);
          }
        }
      }
      msg = nextTile.ember
        ? `${nextFf.callsign} abateu chamas com ${nextItem.shortName} (brasas residuais permanecem — realize rescaldo para estabilizar).${shockNote}`
        : tool === 'hose'
          ? `${nextFf.callsign} extinguiu e resfriou o foco com ${nextItem.shortName} (área estabilizada por 2 turnos)!${shockNote}`
          : `${nextFf.callsign} extinguiu o foco de incêndio com ${nextItem.shortName}!${shockNote}`;
    } else {
      if (tool === 'hose') {
        nextTile.cooledTurns = Math.max(nextTile.cooledTurns ?? 0, 1);
      }
      msg =
        tool === 'hose'
          ? `${nextFf.callsign} reduziu as chamas de Nv.${prevLevel} para Nv.${nextTile.fire} e resfriou a zona com ${nextItem.shortName}.${shockNote}`
          : `${nextFf.callsign} reduziu as chamas de Nv.${prevLevel} para Nv.${nextTile.fire} com ${nextItem.shortName}.${shockNote}`;
    }
  } else {
    nextTile.ember = false;
    const coolDuration = tool === 'hose' ? 2 : 1;
    nextTile.cooledTurns = Math.max(nextTile.cooledTurns ?? 0, coolDuration);
    nextTile.smoke = Math.max(0, nextTile.smoke - 1);
    metrics.embersCleared += 1;
    if (hasOverhaul) {
      nextFf.heat = Math.max(0, nextFf.heat - 10);
    }
    msg = `${nextFf.callsign} eliminou brasas e resfriou a área (rescaldo completo · estabilizada por ${coolDuration} turno(s)).${shockNote}`;
  }

  const finalMsg = `${msg}${waterNote}`;
  appendLog(next, finalMsg);
  return {
    state: syncOrdersAndRadioAfterAction(state, recomputeVisibility(next), ffId, 'fight_fire', target),
    ok: true,
    message: finalMsg,
    sound: shockNote || truckDepleted ? 'alarm' : tool === 'hose' ? 'hose' : 'extinguisher',
    fxPos: target,
  };
}

export function performProtect(state: TacticalGameState, ffId: string, target: GridPos): ActionResult {
  const ff = state.firefighters.find((f) => f.id === ffId);
  if (!ff) return fail(state, 'Bombeiro não encontrado.');
  if (ff.status === 'incapacitated') return fail(state, `${ff.name} está incapacitado.`);
  if (ff.ap < 1) return fail(state, 'Pontos de ação insuficientes.');

  const hasHose = hasEquipment(ff, 'hose');
  const hasExt = hasEquipment(ff, 'extinguisher');
  if (!hasHose && !hasExt) {
    return fail(state, `${ff.callsign} precisa de Mangueira ou Extintor para estabelecer linha de contenção.`);
  }

  const hoseWaterCheck = hasHose
    ? validateHoseWaterDelivery(
        state,
        ffId,
        WATER_CONFIG.hoseProtectWaterLiters,
        WATER_CONFIG.hoseProtectFlowDemandLpm,
      )
    : null;
  const useHose = Boolean(hasHose && hoseWaterCheck?.ok);

  if (!useHose && !hasExt) {
    return fail(
      state,
      hoseWaterCheck && !hoseWaterCheck.ok
        ? hoseWaterCheck.reason
        : 'Conecte uma linha de mangueira para estabelecer linha de contenção.',
    );
  }

  const maxRange = useHose ? getHoseRange(ff) : 1;
  if (!inBounds(state, target.x, target.y)) return fail(state, 'Alvo inválido.');
  if (!hasClearLine(state, ff.pos, target, maxRange, 'water')) {
    return fail(state, 'Sem linha livre até essa passagem para criar linha de contenção.');
  }
  const tile = state.tiles[target.y][target.x];
  if (tile.roomType === 'exterior' || tile.roomType === 'safe_zone') {
    return fail(state, 'Selecione uma célula interna ou passagem próxima às chamas.');
  }

  const next = cloneStateForAction(state);
  const nextFf = next.firefighters.find((f) => f.id === ffId)!;
  const nextTile = next.tiles[target.y][target.x];
  nextFf.ap -= 1;

  let waterNote = '';
  let truckDepleted = false;
  if (useHose && hoseWaterCheck?.ok) {
    const used = consumeWaterFromLine(
      next,
      hoseWaterCheck.line.id,
      WATER_CONFIG.hoseProtectWaterLiters,
      WATER_CONFIG.hoseProtectFlowDemandLpm,
    );
    truckDepleted = used.truckDepleted;
    waterNote = ` [-${WATER_CONFIG.hoseProtectWaterLiters} L · ${used.sourceLabel}]`;
    if (truckDepleted) {
      waterNote += ' ALERTA: Reservatório da ABT esgotado (0 L)!';
      if (next.operations) {
        const depLine = `Turno ${String(next.turn).padStart(2, '0')}: Água da ABT esgotada — Reservatório chegou a 0 L durante linha de contenção.`;
        if (!next.operations.scenarioChanges.includes(depLine)) {
          next.operations.scenarioChanges = [...next.operations.scenarioChanges, depLine];
        }
        next.operations = pushRadioMessage(
          next.operations,
          next.turn,
          'cenario',
          'Logística · ABT Sem Água',
          'Reservatório da ABT-04 chegou a 0 L! Estabeleça linha em hidrante ou solicite Caminhão-Pipa.',
          'critical',
          next.waterSystem.truckPos,
        );
      }
    }
  } else {
    const ext = nextFf.equipment.find((e) => e.kind === 'extinguisher' && (e.charges ?? 0) > 0);
    if (ext && ext.charges !== undefined) ext.charges = Math.max(0, ext.charges - 1);
  }

  const hasMasterLine = Boolean(nextFf.perks?.includes('comb_master_line'));
  const turns = (nextFf.perks?.includes('veteran_hose') ? 2 : 1) + (hasMasterLine ? 2 : 0);
  nextTile.protectedTurns = Math.max(nextTile.protectedTurns ?? 0, turns);
  if (useHose) {
    nextTile.cooledTurns = Math.max(nextTile.cooledTurns ?? 0, turns);
  }
  nextTile.ember = false;
  if (nextTile.fire > 0) {
    nextTile.fire = Math.max(0, nextTile.fire - (hasMasterLine ? 2 : 1));
  }
  ensureMetrics(nextFf).containmentPlaced += 1;

  const msg = `${nextFf.callsign} estabeleceu Linha de Contenção${useHose ? ' e resfriamento' : ''} por ${turns} turno(s) — bloqueia avanço do fogo (-1 PA).${waterNote}`;
  appendLog(next, msg);
  return {
    state: syncOrdersAndRadioAfterAction(state, recomputeVisibility(next), ffId, 'protect', target),
    ok: true,
    message: msg,
    sound: truckDepleted ? 'alarm' : useHose ? 'hose' : 'extinguisher',
    fxPos: target,
  };
}

export function performIsolate(state: TacticalGameState, ffId: string, target: GridPos): ActionResult {
  const ff = state.firefighters.find((f) => f.id === ffId);
  if (!ff) return fail(state, 'Bombeiro não encontrado.');
  if (ff.status === 'incapacitated') return fail(state, `${ff.name} está incapacitado.`);
  if (ff.ap < 1) return fail(state, 'Pontos de ação insuficientes.');
  if (!inBounds(state, target.x, target.y)) return fail(state, 'Alvo inválido.');
  const maxRange = getIsolateRange(ff);
  if (manhattan(ff.pos, target) > maxRange || !hasClearLine(state, ff.pos, target, maxRange, 'water')) {
    return fail(state, 'Aproxime-se do quadro elétrico, válvula de gás ou inflamável para isolar.');
  }

  const tile = state.tiles[target.y][target.x];
  const next = cloneStateForAction(state);
  const nextFf = next.firefighters.find((f) => f.id === ffId)!;
  const nextTile = next.tiles[target.y][target.x];
  const hasHazContainment = Boolean(nextFf.perks?.includes('haz_containment'));

  const applyHazBonusAp = (): string => {
    if (hasHazContainment && !nextFf.usedHazBonusThisTurn) {
      nextFf.ap = Math.min(nextFf.maxAp + 1, nextFf.ap + 1);
      nextFf.usedHazBonusThisTurn = true;
      return ' (+1 PA Isolamento Técnico!)';
    }
    return '';
  };

  // 1. Electrical Panel Shutoff
  if (tile.electricalPanel && !tile.electricalShutoff) {
    nextFf.ap -= 1;
    nextTile.electricalShutoff = true;
    next.hazardsIsolated = (next.hazardsIsolated ?? 0) + 1;
    ensureMetrics(nextFf).hazardsIsolated += 1;
    // De-energize all electrified tiles in the building!
    for (let y = 0; y < next.height; y++) {
      for (let x = 0; x < next.width; x++) {
        next.tiles[y][x].electrified = false;
      }
    }
    const bonusNote = applyHazBonusAp();
    const msg = `${nextFf.callsign} desligou o Quadro Elétrico! Piso desenergizado e risco de curto eliminado (-1 PA).${bonusNote}`;
    if (next.operations) {
      next.operations = pushTraceDecision(next.operations, next.turn, 'tatica', `${nextFf.callsign} desligou quadro elétrico.`);
      next.operations = pushRadioMessage(next.operations, next.turn, 'guarnicao', nextFf.callsign, msg, 'info', target);
    }
    appendLog(next, msg);
    return {
      state: syncOrdersAndRadioAfterAction(state, recomputeVisibility(next), ffId, 'isolate', target),
      ok: true,
      message: msg,
      sound: 'door',
      fxPos: target,
    };
  }

  // 2. Gas / Fuel Valve Shutoff
  if (tile.gasValve && !tile.gasValveClosed) {
    nextFf.ap -= 1;
    nextTile.gasValveClosed = true;
    nextTile.gas = 0;
    next.hazardsIsolated = (next.hazardsIsolated ?? 0) + 1;
    ensureMetrics(nextFf).hazardsIsolated += 1;
    const isFuel = tile.gasSourceKind === 'fuel';
    const fullPurge = nextFf.specialty === 'hazmat' || hasHazContainment;
    // Reduce or fully purge gas/fuel vapors across the same sector
    for (let y = 0; y < next.height; y++) {
      for (let x = 0; x < next.width; x++) {
        if (next.tiles[y][x].roomId === nextTile.roomId) {
          next.tiles[y][x].gas = fullPurge ? 0 : Math.max(0, (next.tiles[y][x].gas ?? 0) - 1);
        }
      }
    }
    const bonusNote = applyHazBonusAp();
    const msg = isFuel
      ? fullPurge
        ? `${nextFf.callsign} fechou a Válvula de Combustível e neutralizou todo o vazamento na pista (-1 PA).${bonusNote}`
        : `${nextFf.callsign} fechou a Válvula de Combustível! Vazamento estancado e risco de ignição reduzido (-1 PA).${bonusNote}`
      : fullPurge
        ? `${nextFf.callsign} fechou o Registro de Gás e purgou toda a nuvem do cômodo (-1 PA).${bonusNote}`
        : `${nextFf.callsign} fechou o Registro de Gás! Vazamento estancado e risco de explosão reduzido (-1 PA).${bonusNote}`;
    if (next.operations) {
      next.operations = pushTraceDecision(next.operations, next.turn, 'tatica', `${nextFf.callsign} fechou válvula de ${isFuel ? 'combustível' : 'gás'}.`);
      next.operations = pushRadioMessage(next.operations, next.turn, 'guarnicao', nextFf.callsign, msg, 'info', target);
    }
    appendLog(next, msg);
    return {
      state: syncOrdersAndRadioAfterAction(state, recomputeVisibility(next), ffId, 'isolate', target),
      ok: true,
      message: msg,
      sound: 'door',
      fxPos: target,
    };
  }

  // 3. Neutralize / cool unignited hazardous fuel drum/tank
  if (tile.hazardFuel && tile.fire === 0) {
    nextFf.ap -= 1;
    nextTile.hazardFuel = false;
    next.hazardsIsolated = (next.hazardsIsolated ?? 0) + 1;
    ensureMetrics(nextFf).hazardsIsolated += 1;
    const bonusNote = applyHazBonusAp();
    const msg = `${nextFf.callsign} isolou e resfriou o material inflamável, eliminando risco de flashover (-1 PA).${bonusNote}`;
    if (next.operations) {
      next.operations = pushTraceDecision(next.operations, next.turn, 'tatica', `${nextFf.callsign} neutralizou inflamável/botijão.`);
      next.operations = pushRadioMessage(next.operations, next.turn, 'guarnicao', nextFf.callsign, msg, 'info', target);
    }
    appendLog(next, msg);
    return {
      state: syncOrdersAndRadioAfterAction(state, recomputeVisibility(next), ffId, 'isolate', target),
      ok: true,
      message: msg,
      sound: 'extinguisher',
      fxPos: target,
    };
  }

  return fail(state, 'Nenhum quadro elétrico ativo, registro de gás ou inflamável isolável nesse ponto.');
}

export function performToggleEdge(state: TacticalGameState, ffId: string, adjacentPos: GridPos): ActionResult {
  const ff = state.firefighters.find((f) => f.id === ffId);
  if (!ff) return fail(state, 'Bombeiro não encontrado.');
  if (ff.status === 'incapacitated') return fail(state, `${ff.name} está incapacitado.`);
  if (ff.ap < 1) return fail(state, 'Pontos de ação insuficientes.');
  if (manhattan(ff.pos, adjacentPos) !== 1) return fail(state, 'Aproxime-se da porta ou janela para interagir.');

  const key = edgeKey(ff.pos, adjacentPos);
  const edge = state.edges[key];
  if (!edge || (edge.kind !== 'door' && edge.kind !== 'window')) {
    return fail(state, 'Não há porta ou janela nesse acesso.');
  }

  if (edge.kind === 'door' && edge.doorState === 'locked') {
    return fail(state, 'Esta porta está emperrada/trancada — utilize Arrombar com ferramenta.');
  }
  if (edge.kind === 'door' && edge.doorState === 'breached') {
    return fail(state, 'A porta foi arrombada e não pode mais ser fechada.');
  }
  if (edge.kind === 'window' && edge.windowState === 'broken') {
    return fail(state, 'A janela já está aberta/quebrada.');
  }

  const next = cloneStateForAction(state);
  const nextFf = next.firefighters.find((f) => f.id === ffId)!;
  const nextEdge = next.edges[key];
  nextFf.ap -= 1;

  let msg = '';
  let openedNow = false;
  if (nextEdge.kind === 'door') {
    nextEdge.doorState = nextEdge.doorState === 'closed' ? 'open' : 'closed';
    openedNow = nextEdge.doorState === 'open';
    msg = openedNow
      ? `${nextFf.callsign} abriu a porta (-1 PA).`
      : `${nextFf.callsign} fechou a porta para conter fumaça e chamas (-1 PA).`;
  } else if (nextEdge.kind === 'window') {
    nextEdge.windowState = nextEdge.windowState === 'closed' ? 'open' : 'closed';
    openedNow = nextEdge.windowState === 'open';
    msg = openedNow
      ? `${nextFf.callsign} abriu a janela para ventilação e acesso (-1 PA).`
      : `${nextFf.callsign} fechou a janela (-1 PA).`;
  }

  if (openedNow) {
    const ffTile = next.tiles[nextFf.pos.y][nextFf.pos.x];
    const otherTile = next.tiles[adjacentPos.y][adjacentPos.x];
    const isInterior = (rt: Tile['roomType']) => rt !== 'exterior' && rt !== 'safe_zone' && rt !== 'porch';
    if (otherTile.smoke >= 2 && ffTile.smoke === 0 && isInterior(ffTile.roomType)) {
      ffTile.smoke = 1;
      msg += ' Fumaça avançou pelo acesso aberto.';
    } else if (ffTile.smoke >= 2 && otherTile.smoke === 0 && isInterior(otherTile.roomType)) {
      otherTile.smoke = 1;
    }
    if (otherTile.fire >= 2 || ffTile.fire >= 2) {
      msg += ' Atenção: entrada de oxigênio pode alimentar chamas ativas neste cômodo!';
    }
  }

  const hoseAlerts =
    (nextEdge.kind === 'door' && nextEdge.doorState === 'closed') ||
    (nextEdge.kind === 'window' && nextEdge.windowState === 'closed')
      ? revalidateHoseLinesAfterEdgeChange(next)
      : [];

  if (hoseAlerts.length > 0) {
    msg += ` ${hoseAlerts.join(' ')}`;
  }

  appendLog(next, msg);
  return {
    state: syncOrdersAndRadioAfterAction(state, recomputeVisibility(next), ffId, 'toggle_edge', adjacentPos),
    ok: true,
    message: msg,
    sound: hoseAlerts.length > 0 ? 'alarm' : 'door',
    fxPos: adjacentPos,
  };
}

export function performBreach(state: TacticalGameState, ffId: string, targetPos: GridPos): ActionResult {
  const ff = state.firefighters.find((f) => f.id === ffId);
  if (!ff) return fail(state, 'Bombeiro não encontrado.');
  if (ff.status === 'incapacitated') return fail(state, `${ff.name} está incapacitado.`);

  const cost = getBreachCost(ff);
  if (ff.ap < cost) return fail(state, `Necessário ${cost} PA para arrombar/remover obstáculo.`);

  const dist = manhattan(ff.pos, targetPos);
  if (dist > 1) return fail(state, 'Aproxime-se do obstáculo ou acesso para intervir.');

  const next = cloneStateForAction(state);
  const nextFf = next.firefighters.find((f) => f.id === ffId)!;
  const targetTile = next.tiles[targetPos.y][targetPos.x];

  // Priority 0: Extricate a victim trapped under rubble (Salvamento Técnico)
  const edgeToTarget = dist === 1 ? getEdge(next.edges, ff.pos, targetPos) : undefined;
  const edgeOpen =
    dist === 0 ||
    !edgeToTarget ||
    edgeToTarget.kind === 'open' ||
    edgeToTarget.doorState === 'open' ||
    edgeToTarget.doorState === 'breached';

  const trappedVictim = next.pois.find(
    (p) =>
      p.kind === 'victim' &&
      p.revealed &&
      !p.rescued &&
      !p.lost &&
      (p.trappedInRubble || p.behaviorState === 'trapped') &&
      posEqual(p.pos, targetPos),
  );
  if (trappedVictim && edgeOpen) {
    trappedVictim.trappedInRubble = false;
    const isConscious = trappedVictim.victimProfile?.conscious !== false && trappedVictim.health > 35;
    trappedVictim.behaviorState = isConscious ? 'injured_limited' : 'incapacitated';
    trappedVictim.clinicalCondition = deriveVictimClinicalCondition(trappedVictim);
    if (targetTile.rubble) {
      targetTile.rubble = false;
    }
    nextFf.ap -= cost;
    ensureMetrics(nextFf).rubbleCleared += 1;
    let structNote = '';
    if (nextFf.perks?.includes('tech_rubble_clear')) {
      next.structuralIntegrity = Math.min(next.maxStructuralIntegrity, next.structuralIntegrity + 1);
      structNote = ' (+1 integridade por escoramento!)';
    }
    const nextNeed = isConscious
      ? 'agora pode receber APH ou auxílio para caminhar'
      : 'agora pode receber APH e ser transportada';
    const msg = `${nextFf.callsign} realizou desencarceramento de ${trappedVictim.name} (-${cost} PA) — ${nextNeed}.${structNote}`;
    appendLog(next, msg);
    return {
      state: syncOrdersAndRadioAfterAction(state, recomputeVisibility(next), ffId, 'breach', targetPos),
      ok: true,
      message: msg,
      sound: 'breach',
      fxPos: targetPos,
    };
  }

  // Clear rubble first if reachable
  if (targetTile.rubble && edgeOpen) {
    targetTile.rubble = false;
    nextFf.ap -= cost;
    ensureMetrics(nextFf).rubbleCleared += 1;
    let structNote = '';
    if (nextFf.perks?.includes('tech_rubble_clear')) {
      next.structuralIntegrity = Math.min(next.maxStructuralIntegrity, next.structuralIntegrity + 1);
      structNote = ' (+1 integridade por escoramento!)';
    }
    const msg = `${nextFf.callsign} removeu escombros e liberou a passagem (-${cost} PA).${structNote}`;
    appendLog(next, msg);
    return {
      state: syncOrdersAndRadioAfterAction(state, recomputeVisibility(next), ffId, 'breach', targetPos),
      ok: true,
      message: msg,
      sound: 'breach',
      fxPos: targetPos,
    };
  }

  if (dist !== 1) return fail(state, 'Selecione uma porta trancada, janela, parede interna, escombros ou vítima presa adjacentes.');

  const key = edgeKey(ff.pos, targetPos);
  const edge = next.edges[key];
  if (!edge) return fail(state, 'Nenhum obstáculo para arrombar nessa direção.');

  const applyBreachSpill = (baseMsg: string): string => {
    const ffTile = next.tiles[nextFf.pos.y][nextFf.pos.x];
    const isInterior = (rt: Tile['roomType']) => rt !== 'exterior' && rt !== 'safe_zone' && rt !== 'porch';
    let extra = '';
    if (targetTile.smoke >= 2 && ffTile.smoke === 0 && isInterior(ffTile.roomType)) {
      ffTile.smoke = 1;
      extra += ' Fumaça extravasou pela abertura.';
    }
    if (targetTile.fire >= 2 || ffTile.fire >= 2) {
      extra += ' Atenção: entrada de oxigênio pode alimentar chamas ativas!';
    }
    return `${baseMsg}${extra}`;
  };

  if (edge.kind === 'door' && (edge.doorState === 'locked' || edge.doorState === 'closed')) {
    edge.doorState = 'breached';
    nextFf.ap -= cost;
    ensureMetrics(nextFf).accessesBreached += 1;
    const msg = applyBreachSpill(`${nextFf.callsign} arrombou a porta trancada (-${cost} PA)!`);
    appendLog(next, msg);
    return {
      state: syncOrdersAndRadioAfterAction(state, recomputeVisibility(next), ffId, 'breach', targetPos),
      ok: true,
      message: msg,
      sound: 'breach',
      fxPos: targetPos,
    };
  }

  if (edge.kind === 'window' && edge.windowState === 'closed') {
    edge.windowState = 'broken';
    nextFf.ap -= cost;
    ensureMetrics(nextFf).accessesBreached += 1;
    const msg = applyBreachSpill(`${nextFf.callsign} rompeu a janela para ventilação e acesso alternativo (-${cost} PA).`);
    appendLog(next, msg);
    return {
      state: syncOrdersAndRadioAfterAction(state, recomputeVisibility(next), ffId, 'breach', targetPos),
      ok: true,
      message: msg,
      sound: 'breach',
      fxPos: targetPos,
    };
  }

  if (edge.kind === 'wall' && !edge.isExterior && edge.wallDamage < 2) {
    if (!hasEquipment(ff, 'axe') && ff.specialty !== 'breaching' && !ff.perks?.includes('tech_forced_entry')) {
      return fail(state, 'É necessário um Machado para abrir passagem em paredes internas.');
    }
    edge.wallDamage = 2;
    const hasStructRead = Boolean(nextFf.perks?.includes('tech_structural_read'));
    if (!nextFf.perks?.includes('rapid_breach') && !hasStructRead) {
      next.structuralIntegrity = Math.max(1, next.structuralIntegrity - 1);
    }
    if (hasStructRead) {
      targetTile.structuralDamage = Math.max(0, targetTile.structuralDamage - 1);
    }
    nextFf.ap -= cost;
    ensureMetrics(nextFf).accessesBreached += 1;
    const msg = applyBreachSpill(`${nextFf.callsign} rompeu a divisória interna criando acesso alternativo (-${cost} PA).`);
    appendLog(next, msg);
    return {
      state: syncOrdersAndRadioAfterAction(state, recomputeVisibility(next), ffId, 'breach', targetPos),
      ok: true,
      message: msg,
      sound: 'breach',
      fxPos: targetPos,
    };
  }

  return fail(state, 'Esse obstáculo não pode ser arrombado.');
}

export function performInspect(state: TacticalGameState, ffId: string, targetPos: GridPos): ActionResult {
  const ff = state.firefighters.find((f) => f.id === ffId);
  if (!ff) return fail(state, 'Bombeiro não encontrado.');
  if (ff.status === 'incapacitated') return fail(state, `${ff.name} está incapacitado.`);
  if (ff.ap < 1) return fail(state, 'Pontos de ação insuficientes.');
  if (manhattan(ff.pos, targetPos) > 1) return fail(state, 'Aproxime-se para inspecionar o ponto.');

  const next = cloneStateForAction(state);
  const nextFf = next.firefighters.find((f) => f.id === ffId)!;
  nextFf.ap -= 1;

  // Reveal area around targetPos
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const nx = targetPos.x + dx;
      const ny = targetPos.y + dy;
      if (inBounds(next, nx, ny)) {
        next.tiles[ny][nx].explored = true;
        next.tiles[ny][nx].visible = true;
      }
    }
  }

  const poi = next.pois.find((p) => !p.revealed && !p.rescued && !p.lost && posEqual(p.pos, targetPos));
  let msg = '';
  if (poi) {
    poi.revealed = true;
    if (poi.kind === 'victim') {
      ensureMetrics(nextFf).victimsLocated += 1;
      const cond = deriveVictimClinicalCondition(poi);
      poi.clinicalCondition = cond;
      const behaviorLabel = poi.behaviorState ? VICTIM_BEHAVIOR_LABEL[poi.behaviorState] : 'Localizada';
      const isAph = nextFf.specialty === 'paramedic' || Boolean(nextFf.perks?.includes('aph_triage'));
      let triageNote = '';
      if (isAph) {
        poi.triageEvaluated = true;
        poi.triagePriority = deriveTriagePriority(poi);
        triageNote = ` · Triagem: ${TRIAGE_PRIORITY_SHORT[poi.triagePriority]}`;
      }
      msg = `${nextFf.callsign} localizou ${poi.name} — ${behaviorLabel}, condição aparente: ${VICTIM_CLINICAL_LABEL[cond]}${triageNote}.`;
    } else {
      msg = `${nextFf.callsign} verificou o ponto suspeito: alarme falso (${poi.name}).`;
    }
  } else {
    const room = next.mission.rooms.find((r) => r.id === next.tiles[targetPos.y][targetPos.x].roomId);
    msg = `${nextFf.callsign} inspecionou ${room?.name ?? 'cômodo'} e mapeou perigos próximos (-1 PA).`;
  }

  appendLog(next, msg);
  return {
    state: syncOrdersAndRadioAfterAction(state, recomputeVisibility(next), ffId, 'inspect', targetPos),
    ok: true,
    message: msg,
    sound: 'inspect',
    fxPos: targetPos,
  };
}

export function performThermalScan(state: TacticalGameState, ffId: string, centerPos: GridPos): ActionResult {
  const ff = state.firefighters.find((f) => f.id === ffId);
  if (!ff) return fail(state, 'Bombeiro não encontrado.');
  if (ff.status === 'incapacitated') return fail(state, `${ff.name} está incapacitado.`);
  if (ff.ap < 1) return fail(state, 'Pontos de ação insuficientes.');
  if (!hasEquipment(ff, 'thermal_camera')) {
    return fail(state, `${ff.callsign} não possui Câmera Térmica.`);
  }
  if (manhattan(ff.pos, centerPos) > 1) return fail(state, 'Selecione uma direção próxima para varredura térmica.');

  const next = cloneStateForAction(state);
  const nextFf = next.firefighters.find((f) => f.id === ffId)!;
  nextFf.ap -= 1;
  const metrics = ensureMetrics(nextFf);
  metrics.thermalScans += 1;

  const cam = nextFf.equipment.find((e) => e.kind === 'thermal_camera');
  if (cam && cam.charges !== undefined) {
    cam.charges = Math.max(0, cam.charges - 1);
  }

  const radius =
    (nextFf.specialty === 'search_rescue' ? 4 : 3) +
    (nextFf.perks?.includes('sr_thermal_sweep') ? 2 : 0);
  const quickLocate = Boolean(nextFf.perks?.includes('sr_quick_locate'));
  let foundVictims = 0;
  let foundFires = 0;

  for (let y = 0; y < next.height; y++) {
    for (let x = 0; x < next.width; x++) {
      if (manhattan(centerPos, { x, y }) <= radius) {
        next.tiles[y][x].explored = true;
        next.tiles[y][x].thermalRevealed = true;
        if (next.tiles[y][x].fire > 0 || next.tiles[y][x].ember) foundFires += 1;
      }
    }
  }

  for (const poi of next.pois) {
    if (poi.rescued || poi.lost) continue;
    if (manhattan(centerPos, poi.pos) <= radius) {
      poi.thermalIdentified = true;
      if (poi.kind === 'victim') {
        foundVictims += 1;
        if (quickLocate && !poi.revealed) {
          poi.revealed = true;
          metrics.victimsLocated += 1;
        }
      } else {
        // Thermal camera immediately rules out cold false alarms!
        poi.revealed = true;
      }
    }
  }

  const quickNote = quickLocate && foundVictims > 0 ? ' Vítimas reveladas diretamente no mapa!' : '';
  const msg = `${nextFf.callsign} fez varredura térmica (raio ${radius}): ${foundVictims} sinal(is) de vida e ${foundFires} foco(s) de calor detectados.${quickNote}`;
  appendLog(next, msg);
  return {
    state: syncOrdersAndRadioAfterAction(state, recomputeVisibility(next), ffId, 'thermal', centerPos),
    ok: true,
    message: msg,
    sound: 'thermal',
    fxPos: centerPos,
  };
}

export function performFirstAid(state: TacticalGameState, ffId: string, targetPos: GridPos): ActionResult {
  const ff = state.firefighters.find((f) => f.id === ffId);
  if (!ff) return fail(state, 'Bombeiro não encontrado.');
  if (ff.status === 'incapacitated') return fail(state, `${ff.name} está incapacitado.`);
  if (ff.ap < 1) return fail(state, 'Pontos de ação insuficientes.');
  if (manhattan(ff.pos, targetPos) > 1) return fail(state, 'Aproxime-se para prestar atendimento.');

  const next = cloneStateForAction(state);
  const nextFf = next.firefighters.find((f) => f.id === ffId)!;
  const hasTriage = Boolean(nextFf.perks?.includes('aph_triage'));
  const hasFieldStab = Boolean(nextFf.perks?.includes('aph_field_stabilize'));

  // Priority 1: Assist injured/incapacitated teammate
  const other = next.firefighters.find(
    (f) => f.id !== ffId && posEqual(f.pos, targetPos) && (f.status !== 'operational' || f.health < 90 || f.heat >= 45 || (f.smokeExposure ?? 0) >= 28),
  );
  if (other) {
    nextFf.ap -= 1;
    const isAphSpecialist = nextFf.specialty === 'paramedic' || hasEquipment(nextFf, 'medkit');
    const baseHeal = isAphSpecialist ? 40 : 22;
    const heal = baseHeal + (hasTriage ? 15 : 0) + (hasFieldStab ? 15 : 0);
    other.health = Math.min(100, other.health + heal);
    other.heat = Math.max(0, other.heat - (isAphSpecialist ? 35 : 22));
    other.exhaustion = Math.max(0, other.exhaustion - (isAphSpecialist ? 35 : 22));
    other.smokeExposure = Math.max(0, (other.smokeExposure ?? 0) - (isAphSpecialist ? 40 : 25));
    if (other.status === 'incapacitated' && other.health >= 20) {
      other.status = 'injured';
      other.maxAp = 3;
      other.ap = Math.max(other.ap, 1);
    } else if (other.health > 45 && other.exhaustion < 80) {
      other.status = 'operational';
      other.maxAp = computeFirefighterMaxAp(other);
    }
    other.operationalCondition = computeFirefighterOperationalCondition(other);
    ensureMetrics(nextFf).victimsStabilized += 1;
    const msg = `${nextFf.callsign} prestou socorro a ${other.callsign} (condição operacional: ${FF_CONDITION_LABEL[other.operationalCondition]}).`;
    appendLog(next, msg);
    return {
      state: syncOrdersAndRadioAfterAction(state, recomputeVisibility(next), ffId, 'first_aid', targetPos),
      ok: true,
      message: msg,
      sound: 'medkit',
      fxPos: targetPos,
    };
  }

  // Priority 2: Triage & Pre-Hospital Care (APH) on a revealed victim
  const victim = next.pois.find(
    (p) => p.kind === 'victim' && p.revealed && !p.rescued && !p.lost && posEqual(p.pos, targetPos),
  );
  if (victim) {
    nextFf.ap -= 1;
    const isAphSpecialist = nextFf.specialty === 'paramedic' || hasEquipment(nextFf, 'medkit');
    const baseHeal = isAphSpecialist ? 30 : 15;
    const heal =
      baseHeal +
      (nextFf.perks?.includes('fast_extract') ? 12 : 0) +
      (hasTriage ? 14 : 0) +
      (hasFieldStab ? 10 : 0);

    const stepsDone: string[] = [];

    // 1. Initial evaluation & triage priority assignment
    if (!victim.triageEvaluated) {
      victim.triageEvaluated = true;
      victim.triagePriority = deriveTriagePriority(victim);
      stepsDone.push(`triagem ${TRIAGE_PRIORITY_SHORT[victim.triagePriority]}`);
    }

    // 2. Hemorrhage control
    if (victim.bleeding && !victim.hemorrhageControlled) {
      victim.hemorrhageControlled = true;
      victim.bleeding = false;
      stepsDone.push('hemorragia controlada');
    }

    // 3. Wound care & mobility support
    if (victim.wounded && !victim.woundTreated && (isAphSpecialist || victim.stabilized)) {
      victim.woundTreated = true;
      stepsDone.push('curativo aplicado');
      if (victim.behaviorState === 'injured_limited' && !victim.trappedInRubble) {
        victim.behaviorState = 'cooperative';
      }
    }

    // 4. Calm panicked / disoriented victims so they cooperate during evacuation
    if (victim.behaviorState === 'panicked' || victim.behaviorState === 'disoriented') {
      victim.behaviorState = 'cooperative';
      victim.calmedByTeam = true;
      stepsDone.push('vítima acalmada');
    }

    // 5. Clinical stabilization & exposure mitigation
    const wasAlreadyStabilized = victim.stabilized;
    victim.health = Math.min(100, victim.health + heal);
    victim.smokeExposure = Math.max(0, (victim.smokeExposure ?? 0) - (isAphSpecialist ? 30 : 15));
    victim.heatExposure = Math.max(0, (victim.heatExposure ?? 0) - (isAphSpecialist ? 30 : 15));
    victim.stabilized = true;
    stepsDone.push('estabilizada');

    // 6. Transport preparation (1-step for APH specialist / medkit; 2nd care step for non-APH)
    if (!victim.transportPrepared && (isAphSpecialist || wasAlreadyStabilized)) {
      victim.transportPrepared = true;
      stepsDone.push('preparada para transporte');
    }

    // Refresh clinical condition & triage priority after treatment
    victim.clinicalCondition = deriveVictimClinicalCondition(victim);
    victim.triagePriority = deriveTriagePriority(victim);

    ensureMetrics(nextFf).victimsStabilized += 1;
    const condLabel = VICTIM_CLINICAL_LABEL[victim.clinicalCondition];
    const msg = `${nextFf.callsign} realizou APH em ${victim.name} (${stepsDone.join(', ')} · condição: ${condLabel}).`;
    appendLog(next, msg);
    return {
      state: syncOrdersAndRadioAfterAction(state, next, ffId, 'first_aid', targetPos),
      ok: true,
      message: msg,
      sound: 'medkit',
      fxPos: targetPos,
    };
  }

  return fail(state, 'Nenhuma vítima revelada ou bombeiro ferido nesse local.');
}

export function performCarryOrDrop(state: TacticalGameState, ffId: string, targetPos: GridPos): ActionResult {
  const ff = state.firefighters.find((f) => f.id === ffId);
  if (!ff) return fail(state, 'Bombeiro não encontrado.');
  if (ff.status === 'incapacitated') return fail(state, `${ff.name} está incapacitado.`);
  if (ff.ap < 1) return fail(state, 'Pontos de ação insuficientes.');

  const next = cloneStateForAction(state);
  const nextFf = next.firefighters.find((f) => f.id === ffId)!;

  // Release escorted walking victim if currently escorting
  if (nextFf.escortingVictimId) {
    const victim = next.pois.find((p) => p.id === nextFf.escortingVictimId);
    if (!posEqual(nextFf.pos, targetPos) && !(victim && posEqual(victim.pos, targetPos))) {
      return fail(state, 'Clique na sua própria posição para concluir ou interromper o acompanhamento.');
    }
    nextFf.ap -= 1;
    nextFf.escortingVictimId = null;
    if (victim) {
      victim.escortedBy = null;
      const rescuedNow = isSafeZoneTile(next, nextFf.pos) || isSafeZoneTile(next, victim.pos);
      if (rescuedNow) {
        victim.pos = isSafeZoneTile(next, nextFf.pos) ? { ...nextFf.pos } : { ...victim.pos };
        victim.rescued = true;
        victim.abandonedInHazard = false;
        const cond = deriveVictimClinicalCondition(victim);
        victim.referredForCare =
          Boolean(next.operations?.ambulanceActive) ||
          cond !== 'estavel' ||
          Boolean(victim.wounded) ||
          Boolean(victim.bleeding) ||
          (victim.smokeExposure ?? 0) >= 20;
        if (next.operations?.ambulanceActive) {
          victim.stabilized = true;
          victim.bleeding = false;
          victim.hemorrhageControlled = true;
        }
        ensureMetrics(nextFf).victimsRescued += 1;
        const msg = next.operations?.ambulanceActive
          ? `${nextFf.callsign} concluiu a condução de ${victim.name} até a Zona Segura — recepção imediata pela Ambulância USA!`
          : `${nextFf.callsign} concluiu a condução de ${victim.name} até a Zona Segura!`;
        if (next.operations) {
          next.operations = pushTraceDecision(next.operations, next.turn, 'tatica', msg);
          next.operations = pushRadioMessage(
            next.operations,
            next.turn,
            'guarnicao',
            `${nextFf.callsign} · Resgate`,
            msg,
            'info',
            victim.pos,
          );
        }
        appendLog(next, msg);
        return {
          state: syncOrdersAndRadioAfterAction(state, next, ffId, 'carry', targetPos),
          ok: true,
          message: msg,
          sound: 'rescue',
          fxPos: targetPos,
        };
      }
      const vt = next.tiles[victim.pos.y][victim.pos.x];
      const leftInDanger = vt.fire > 0 || vt.smoke >= 2 || (vt.gas ?? 0) > 0;
      if (leftInDanger) {
        victim.abandonedInHazard = true;
      }
      const msg = leftInDanger
        ? `${nextFf.callsign} interrompeu o acompanhamento de ${victim.name} em área de risco (-1 PA). Atenção: vítima exposta!`
        : `${nextFf.callsign} posicionou ${victim.name} em espera no local (-1 PA).`;
      appendLog(next, msg);
      return {
        state: syncOrdersAndRadioAfterAction(state, next, ffId, 'carry', targetPos),
        ok: true,
        message: msg,
        sound: leftInDanger ? 'alarm' : 'pickup',
        fxPos: targetPos,
      };
    }
  }

  // Drop if currently carrying
  if (nextFf.carryingId) {
    if (!posEqual(nextFf.pos, targetPos)) {
      return fail(state, 'Clique na sua própria posição para pousar a pessoa transportada.');
    }
    nextFf.ap -= 1;
    let leftInDanger = false;
    if (nextFf.carryingKind === 'victim') {
      const victim = next.pois.find((p) => p.id === nextFf.carryingId);
      if (victim) {
        victim.carriedBy = null;
        victim.pos = { ...nextFf.pos };
        if (isSafeZoneTile(next, nextFf.pos)) {
          victim.rescued = true;
          victim.referredForCare = true;
          if (next.operations?.ambulanceActive) {
            victim.stabilized = true;
            victim.bleeding = false;
            victim.hemorrhageControlled = true;
          }
          victim.abandonedInHazard = false;
          ensureMetrics(nextFf).victimsRescued += 1;
        } else {
          const vt = next.tiles[victim.pos.y][victim.pos.x];
          leftInDanger = vt.fire > 0 || vt.smoke >= 2 || (vt.gas ?? 0) > 0;
          if (leftInDanger) {
            victim.abandonedInHazard = true;
          }
        }
      }
    }
    const rescuedNow = isSafeZoneTile(next, nextFf.pos);
    nextFf.carryingId = null;
    nextFf.carryingKind = null;
    nextFf.carryTurns = 0;
    const msg = rescuedNow
      ? next.operations?.ambulanceActive
        ? `${nextFf.callsign} entregou a vítima diretamente à equipe da Ambulância USA/SAMU na Zona Segura!`
        : `${nextFf.callsign} concluiu o resgate no Ponto de Triagem (Zona Segura)!`
      : leftInDanger
        ? `${nextFf.callsign} deixou a vítima em área com risco ativo (-1 PA). Alerta de agravamento!`
        : `${nextFf.callsign} pousou a pessoa transportada no local (-1 PA).`;
    if (rescuedNow && next.operations) {
      next.operations = pushTraceDecision(next.operations, next.turn, 'tatica', msg);
      next.operations = pushRadioMessage(next.operations, next.turn, 'guarnicao', nextFf.callsign, msg, 'info', nextFf.pos);
    }
    appendLog(next, msg);
    return {
      state: syncOrdersAndRadioAfterAction(state, next, ffId, 'carry', targetPos),
      ok: true,
      message: msg,
      sound: rescuedNow ? 'rescue' : leftInDanger ? 'alarm' : 'pickup',
      fxPos: targetPos,
    };
  }

  if (manhattan(nextFf.pos, targetPos) > 1 || !hasClearLine(next, nextFf.pos, targetPos, 1, 'water')) {
    return fail(state, 'Aproxime-se da vítima com acesso livre para conduzi-la ou transportá-la.');
  }

  // Engage revealed victim (extrication check -> escort vs physical carry)
  const victim = next.pois.find(
    (p) =>
      p.kind === 'victim' &&
      p.revealed &&
      !p.rescued &&
      !p.lost &&
      !p.carriedBy &&
      !p.escortedBy &&
      posEqual(p.pos, targetPos),
  );
  if (victim) {
    const mobility = getVictimMobilityMode(victim);
    if (mobility === 'trapped') {
      return fail(
        state,
        `${victim.name} está presa em escombros — use Arrombar [B] para desencarceramento técnico antes da retirada.`,
      );
    }

    nextFf.ap -= 1;
    victim.abandonedInHazard = false;

    if (mobility === 'can_escort' || mobility === 'assisted_walk') {
      nextFf.escortingVictimId = victim.id;
      victim.escortedBy = nextFf.id;
      if (victim.behaviorState === 'panicked' || victim.behaviorState === 'disoriented') {
        victim.behaviorState = 'cooperative';
        victim.calmedByTeam = true;
      }
      const modeNote =
        mobility === 'assisted_walk'
          ? 'com apoio para caminhar (mobilidade reduzida)'
          : 'a pé (acompanhando a guarnição sem sobrecarga)';
      const msg = `${nextFf.callsign} iniciou a condução de ${victim.name} ${modeNote} — leve até a Zona Segura.`;
      appendLog(next, msg);
      return {
        state: syncOrdersAndRadioAfterAction(state, next, ffId, 'carry', targetPos),
        ok: true,
        message: msg,
        sound: 'pickup',
        fxPos: targetPos,
      };
    }

    // Incapacitated victim requires physical carry
    nextFf.carryingId = victim.id;
    nextFf.carryingKind = 'victim';
    victim.carriedBy = nextFf.id;
    victim.pos = { ...nextFf.pos };
    const prepNote = victim.transportPrepared
      ? 'vítima preparada para transporte (deslocamento otimizado)'
      : 'movimento mais lento — leve à Zona Segura';
    const msg = `${nextFf.callsign} iniciou o transporte de ${victim.name} (${prepNote}).`;
    appendLog(next, msg);
    return {
      state: syncOrdersAndRadioAfterAction(state, next, ffId, 'carry', targetPos),
      ok: true,
      message: msg,
      sound: 'pickup',
      fxPos: targetPos,
    };
  }

  // Pick up incapacitated teammate
  const downed = next.firefighters.find(
    (f) => f.id !== ffId && f.status === 'incapacitated' && posEqual(f.pos, targetPos),
  );
  if (downed) {
    nextFf.ap -= 1;
    nextFf.carryingId = downed.id;
    nextFf.carryingKind = 'firefighter';
    downed.pos = { ...nextFf.pos };
    const msg = `${nextFf.callsign} ergueu ${downed.name} para evacuação até a Zona Segura!`;
    appendLog(next, msg);
    return {
      state: syncOrdersAndRadioAfterAction(state, next, ffId, 'carry', targetPos),
      ok: true,
      message: msg,
      sound: 'pickup',
      fxPos: targetPos,
    };
  }

  return fail(state, 'Nenhuma vítima revelada ou colega incapacitado para conduzir ou carregar.');
}

export function performResupply(state: TacticalGameState, ffId: string): ActionResult {
  const ff = state.firefighters.find((f) => f.id === ffId);
  if (!ff) return fail(state, 'Bombeiro não encontrado.');
  if (ff.status === 'incapacitated') return fail(state, `${ff.name} está incapacitado.`);
  if (ff.ap < 1) return fail(state, 'Pontos de ação insuficientes.');
  if (!isResupplyTile(state, ff.pos)) {
    return fail(state, 'Desloque-se até a Viatura ABT / Zona Segura para reabastecer.');
  }

  const next = cloneStateForAction(state);
  const nextFf = next.firefighters.find((f) => f.id === ffId)!;
  nextFf.ap -= 1;
  nextFf.air = 100;
  nextFf.heat = Math.max(0, nextFf.heat - 35);
  nextFf.exhaustion = Math.max(0, nextFf.exhaustion - 30);
  nextFf.smokeExposure = 0;
  nextFf.carryTurns = 0;
  nextFf.operationalCondition = computeFirefighterOperationalCondition(nextFf);
  for (const eq of nextFf.equipment) {
    if (eq.maxCharges !== undefined) {
      eq.charges = eq.maxCharges;
    }
  }
  const msg = `${nextFf.callsign} reabasteceu cilindro do EPR (Cheio), reduziu calor/desgaste e recarregou equipamentos na ABT (-1 PA).`;
  appendLog(next, msg);
  return {
    state: syncOrdersAndRadioAfterAction(state, next, ffId, 'resupply', nextFf.pos),
    ok: true,
    message: msg,
    sound: 'resupply',
    fxPos: nextFf.pos,
  };
}

export function performTradeEquipment(
  state: TacticalGameState,
  ffId: string,
  targetPos: GridPos,
): ActionResult {
  const ff = state.firefighters.find((f) => f.id === ffId);
  if (!ff) return fail(state, 'Bombeiro não encontrado.');
  if (ff.status === 'incapacitated') return fail(state, `${ff.name} está incapacitado.`);
  if (ff.ap < 1) return fail(state, 'Pontos de ação insuficientes.');

  const partner = state.firefighters.find(
    (f) => f.id !== ffId && f.status !== 'incapacitated' && posEqual(f.pos, targetPos) && manhattan(ff.pos, f.pos) <= 1,
  );
  if (!partner) return fail(state, 'Selecione um bombeiro adjacente para trocar equipamento.');

  // Transfer first transferable non-SCBA tool (prioritize extinguisher/axe/thermal/hose)
  const transferableIdx = ff.equipment.findIndex((e) => e.kind !== 'scba');
  if (transferableIdx === -1) return fail(state, `${ff.callsign} não tem ferramenta disponível para transferir.`);

  const next = cloneStateForAction(state);
  const nextFf = next.firefighters.find((f) => f.id === ffId)!;
  const nextPartner = next.firefighters.find((f) => f.id === partner.id)!;

  const [item] = nextFf.equipment.splice(transferableIdx, 1);
  nextPartner.equipment.push(item);
  nextFf.ap -= 1;

  let hoseNote = '';
  if (item.kind === 'hose') {
    const prevLen = next.waterSystem.hoseLines.length;
    next.waterSystem.hoseLines = next.waterSystem.hoseLines.filter((l) => l.firefighterId !== ffId);
    if (next.waterSystem.hoseLines.length < prevLen) {
      hoseNote = ' (linha anterior desconectada).';
    }
  }

  const msg = `${nextFf.callsign} transferiu ${item.name} para ${nextPartner.callsign} (-1 PA).${hoseNote}`;
  appendLog(next, msg);
  return { state: next, ok: true, message: msg, sound: 'trade', fxPos: targetPos };
}

export function performSupport(
  state: TacticalGameState,
  ffId: string,
  targetPos: GridPos,
): ActionResult {
  const ff = state.firefighters.find((f) => f.id === ffId);
  if (!ff) return fail(state, 'Bombeiro não encontrado.');
  if (ff.status === 'incapacitated') return fail(state, `${ff.name} está incapacitado.`);
  if (ff.ap < 1) return fail(state, 'Pontos de ação insuficientes.');
  if (ff.usedSupportThisTurn) return fail(state, `${ff.callsign} já coordenou apoio neste turno.`);

  const ally = state.firefighters.find(
    (f) => f.id !== ffId && f.status !== 'incapacitated' && posEqual(f.pos, targetPos) && manhattan(ff.pos, f.pos) <= 3,
  );
  if (!ally) return fail(state, 'Selecione um bombeiro operacional a até 3 células para apoiar.');

  const next = cloneStateForAction(state);
  const nextFf = next.firefighters.find((f) => f.id === ffId)!;
  const nextAlly = next.firefighters.find((f) => f.id === ally.id)!;
  nextFf.ap -= 1;
  nextFf.usedSupportThisTurn = true;
  nextAlly.ap = Math.min(nextAlly.maxAp + 1, nextAlly.ap + 1);

  const msg = `${nextFf.callsign} coordenou apoio tático: ${nextAlly.callsign} ganhou +1 PA neste turno!`;
  appendLog(next, msg);
  return { state: next, ok: true, message: msg, sound: 'support', fxPos: targetPos };
}

export function toggleScba(state: TacticalGameState, ffId: string): ActionResult {
  const next = cloneStateForAction(state);
  const ff = next.firefighters.find((f) => f.id === ffId);
  if (!ff) return fail(state, 'Bombeiro não encontrado.');
  const scba = ff.equipment.find((e) => e.kind === 'scba');
  if (!scba) return fail(state, `${ff.callsign} não possui EPR.`);
  scba.active = scba.active === false ? true : false;
  const msg = scba.active
    ? `${ff.callsign} ativou o EPR (máscara respiratória conectada).`
    : `${ff.callsign} desacoplou o EPR para poupar reserva de ar.`;
  appendLog(next, msg);
  return { state: next, ok: true, message: msg, sound: 'door', fxPos: ff.pos };
}

export function toggleFirefighterSquad(state: TacticalGameState, ffId: string): ActionResult {
  const next = cloneStateForAction(state);
  const ff = next.firefighters.find((f) => f.id === ffId);
  if (!ff) return fail(state, 'Bombeiro não encontrado.');
  ff.squad = ff.squad === 'bravo' ? 'alfa' : 'bravo';
  const label = ff.squad === 'alfa' ? 'Equipe ALFA' : 'Equipe BRAVO';
  const msg = `${ff.callsign} realocado para ${label} (0 PA — coordenação tática).`;
  appendLog(next, msg);
  return { state: next, ok: true, message: msg, sound: 'support', fxPos: ff.pos };
}

export function performCallReinforcement(state: TacticalGameState): ActionResult {
  if (state.reinforcementCalled) {
    return fail(state, 'Reforço já foi acionado nesta ocorrência.');
  }
  if (state.turn < 2) {
    return fail(state, 'A guarnição de apoio estará disponível para despacho a partir do Turno 02.');
  }

  const spawnPos =
    state.mission.safeZoneTiles.find(
      (p) => !getFirefighterAt(state, p) && state.tiles[p.y][p.x].prop !== 'truck',
    ) ?? { x: 1, y: 2 };

  const next = cloneStateForAction(state);
  const reinforcement = createReinforcementFirefighter(spawnPos);
  next.firefighters.push(reinforcement);
  next.reinforcementCalled = true;
  next.selectedFirefighterId = reinforcement.id;
  next.activeMode = 'move';
  const msg = `Reforço chegou! ${reinforcement.name} posicionado na Zona Segura (4 PA · Extintor e Halligan).`;
  if (next.operations) {
    next.operations = {
      ...next.operations,
      supports: {
        ...next.operations.supports,
        bombeiros: {
          ...next.operations.supports.bombeiros,
          status: 'on_scene',
          etaTurnsRemaining: 0,
          requestedTurn: next.turn,
          arrivedTurn: next.turn,
          effectApplied: true,
        },
      },
    };
    next.operations = pushRadioMessage(next.operations, next.turn, 'apoio', 'Reforço · Chegada', msg, 'info', spawnPos);
    next.operations = pushTraceDecision(next.operations, next.turn, 'apoio', msg);
    next.operations = appendTimelineEntry(next.operations, {
      turn: next.turn,
      category: 'reforco',
      title: `Reforço no local: ${reinforcement.callsign}`,
      detail: msg,
      severity: 'info',
      actor: reinforcement.callsign,
      pos: spawnPos,
      dedupeKey: 'sup_arr_bombeiros',
    });
  }
  appendLog(next, msg);
  return {
    state: recomputeVisibility(next),
    ok: true,
    message: msg,
    sound: 'support',
    fxPos: spawnPos,
  };
}

/**
 * Establishes or reconnects a physical hose line between a water source (ABT truck or connected hydrant)
 * and a hose-equipped firefighter along the shortest valid path within max length.
 */
export function performEstablishHoseLine(
  state: TacticalGameState,
  ffId: string,
  sourceKind: WaterSourceKind,
  sourceId: string,
): ActionResult {
  const ff = state.firefighters.find((f) => f.id === ffId);
  if (!ff) return fail(state, 'Bombeiro não encontrado.');
  if (ff.status === 'incapacitated') return fail(state, `${ff.name} está incapacitado.`);
  if (ff.ap < 1) return fail(state, 'Pontos de ação insuficientes.');
  if (!hasEquipment(ff, 'hose')) {
    return fail(state, `${ff.callsign} não possui mangueira equipada para estender linha.`);
  }

  let sourcePos: GridPos;
  let sourceLabel: string;
  if (sourceKind === 'truck') {
    sourcePos = { ...state.waterSystem.truckPos };
    sourceLabel = 'Viatura ABT-04';
  } else {
    const hydrant = getHydrantById(state, sourceId);
    if (!hydrant || !hydrant.operational) {
      return fail(state, 'Hidrante não encontrado ou inoperante.');
    }
    if (!hydrant.connected) {
      return fail(
        state,
        `${hydrant.name} ainda não foi acoplado! Aproxime um bombeiro e conecte o hidrante primeiro.`,
      );
    }
    sourcePos = { ...hydrant.pos };
    sourceLabel = hydrant.name;
  }

  const maxLen = WATER_CONFIG.hoseMaxLengthCells;
  const path = computeHosePath(state, sourcePos, ff.pos, maxLen);
  if (!path) {
    return fail(
      state,
      `Impossível traçar linha até ${sourceLabel}: distância acima de ${maxLen} células ou passagem bloqueada por porta fechada/escombros.`,
    );
  }

  const next = cloneStateForAction(state);
  const nextFf = next.firefighters.find((f) => f.id === ffId)!;
  nextFf.ap -= 1;

  const isTruckEmpty = sourceKind === 'truck' && next.waterSystem.truckWaterLiters <= 0;
  const newLine: HoseLineState = {
    id: `hose_${ffId}`,
    firefighterId: ffId,
    sourceKind,
    sourceId: sourceKind === 'truck' ? TRUCK_SOURCE_ID : sourceId,
    sourcePos,
    path,
    maxLength: maxLen,
    status: isTruckEmpty ? 'no_water' : 'connected',
    statusReason: isTruckEmpty ? 'Reservatório da viatura ABT esgotado (0 L).' : undefined,
  };

  next.waterSystem.hoseLines = next.waterSystem.hoseLines.filter((l) => l.firefighterId !== ffId);
  next.waterSystem.hoseLines.push(newLine);
  next.waterSystem.telemetry.hoseLinesEstablished += 1;
  if (!next.waterSystem.telemetry.sourcesUsed.includes(sourceLabel)) {
    next.waterSystem.telemetry.sourcesUsed.push(sourceLabel);
  }

  const len = getHoseLineLength(newLine);
  const emptyWarn = isTruckEmpty ? ' (ATENÇÃO: reservatório ABT sem água — reabasteça em um hidrante!)' : '';
  const msg = `${nextFf.callsign} estendeu linha de mangueira a partir de ${sourceLabel} (${len}/${maxLen} cél., -1 PA).${emptyWarn}`;
  appendLog(next, msg);
  return {
    state: syncOrdersAndRadioAfterAction(state, next, ffId, 'hose_line', sourcePos),
    ok: true,
    message: msg,
    sound: isTruckEmpty ? 'alarm' : 'resupply',
    fxPos: sourcePos,
  };
}

/**
 * Connects a street/industrial hydrant (requires proximity <= 1 tile and 1 PA).
 * If the firefighter also carries a hose, immediately establishes their hose line to this hydrant.
 */
export function performConnectHydrant(
  state: TacticalGameState,
  ffId: string,
  hydrantPos: GridPos,
): ActionResult {
  const ff = state.firefighters.find((f) => f.id === ffId);
  if (!ff) return fail(state, 'Bombeiro não encontrado.');
  if (ff.status === 'incapacitated') return fail(state, `${ff.name} está incapacitado.`);
  if (ff.ap < 1) return fail(state, 'Pontos de ação insuficientes.');

  const hydrant = getHydrantAt(state, hydrantPos);
  if (!hydrant || !hydrant.operational) {
    return fail(state, 'Nenhum hidrante operacional nessa célula.');
  }
  if (manhattan(ff.pos, hydrant.pos) > 1) {
    return fail(state, `Aproxime-se do ${hydrant.name} (distância máx. 1 célula) para acoplar a tomada.`);
  }
  if (hydrant.connected) {
    return fail(state, `${hydrant.name} já está conectado e pressurizado.`);
  }

  const next = cloneStateForAction(state);
  const nextFf = next.firefighters.find((f) => f.id === ffId)!;
  const nextHyd = next.waterSystem.hydrants.find((h) => h.id === hydrant.id)!;
  nextFf.ap -= 1;
  nextHyd.connected = true;

  if (!next.waterSystem.telemetry.sourcesUsed.includes(nextHyd.name)) {
    next.waterSystem.telemetry.sourcesUsed.push(nextHyd.name);
  }

  let extra = '';
  if (hasEquipment(nextFf, 'hose')) {
    const path = computeHosePath(next, nextHyd.pos, nextFf.pos, WATER_CONFIG.hoseMaxLengthCells);
    if (path) {
      const line: HoseLineState = {
        id: `hose_${ffId}`,
        firefighterId: ffId,
        sourceKind: 'hydrant',
        sourceId: nextHyd.id,
        sourcePos: { ...nextHyd.pos },
        path,
        maxLength: WATER_CONFIG.hoseMaxLengthCells,
        status: 'connected',
      };
      next.waterSystem.hoseLines = next.waterSystem.hoseLines.filter((l) => l.firefighterId !== ffId);
      next.waterSystem.hoseLines.push(line);
      next.waterSystem.telemetry.hoseLinesEstablished += 1;
      extra = ` Linha de ataque acoplada (${getHoseLineLength(line)}/${line.maxLength} cél.)!`;
    }
  }

  const msg = `${nextFf.callsign} conectou e pressurizou ${nextHyd.name} (${nextHyd.flowRateLpm} L/min contínuo, -1 PA).${extra}`;
  appendLog(next, msg);
  return {
    state: syncOrdersAndRadioAfterAction(state, recomputeVisibility(next), ffId, 'hose_line', hydrant.pos),
    ok: true,
    message: msg,
    sound: 'resupply',
    fxPos: hydrant.pos,
  };
}

/**
 * Connects a supply line from a connected hydrant to the ABT truck and immediately transfers water.
 * Also enables automatic turn-by-turn ABT replenishment while the hydrant stays within supply range.
 */
export function performRefillTruckFromHydrant(
  state: TacticalGameState,
  ffId: string,
  hydrantId?: string,
): ActionResult {
  const ff = state.firefighters.find((f) => f.id === ffId);
  if (!ff) return fail(state, 'Bombeiro não encontrado.');
  if (ff.status === 'incapacitated') return fail(state, `${ff.name} está incapacitado.`);
  if (ff.ap < 1) return fail(state, 'Pontos de ação insuficientes.');

  const candidateHydrant = hydrantId
    ? getHydrantById(state, hydrantId)
    : state.waterSystem.hydrants.find(
        (h) =>
          h.operational &&
          h.connected &&
          (manhattan(ff.pos, h.pos) <= 1 || (isResupplyTile(state, ff.pos) && canHydrantSupplyTruck(state, h))),
      );

  if (!candidateHydrant || !candidateHydrant.operational) {
    return fail(state, 'Nenhum hidrante conectado próximo para reabastecer a viatura ABT.');
  }
  if (!candidateHydrant.connected) {
    return fail(state, `Conecte primeiro o ${candidateHydrant.name} antes de puxar a linha adutora.`);
  }

  const nearHydrant = manhattan(ff.pos, candidateHydrant.pos) <= 1;
  const nearTruck = isResupplyTile(state, ff.pos);
  if (!nearHydrant && !nearTruck) {
    return fail(state, `Aproxime-se do ${candidateHydrant.name} ou da Viatura ABT para reabastecer.`);
  }
  if (!canHydrantSupplyTruck(state, candidateHydrant)) {
    return fail(
      state,
      `${candidateHydrant.name} está longe demais da Viatura ABT (máx. ${WATER_CONFIG.supplyLineMaxLengthCells} células). Reposicione a ABT ou use outro hidrante.`,
    );
  }
  if (
    candidateHydrant.supplyingTruck &&
    state.waterSystem.truckWaterLiters >= state.waterSystem.truckMaxWaterLiters
  ) {
    return fail(state, 'Reservatório da Viatura ABT já está em 100% e recebendo adutora contínua.');
  }

  const next = cloneStateForAction(state);
  const nextFf = next.firefighters.find((f) => f.id === ffId)!;
  const nextHyd = next.waterSystem.hydrants.find((h) => h.id === candidateHydrant.id)!;
  nextFf.ap -= 1;
  nextHyd.supplyingTruck = true;

  const prevLiters = next.waterSystem.truckWaterLiters;
  next.waterSystem.truckWaterLiters = Math.min(
    next.waterSystem.truckMaxWaterLiters,
    next.waterSystem.truckWaterLiters + WATER_CONFIG.hydrantRefillLitersPerAction,
  );
  const added = next.waterSystem.truckWaterLiters - prevLiters;
  next.waterSystem.telemetry.refillsCount += 1;
  if (!next.waterSystem.telemetry.sourcesUsed.includes(nextHyd.name)) {
    next.waterSystem.telemetry.sourcesUsed.push(nextHyd.name);
  }

  // Restore any truck lines that were dry
  for (const line of next.waterSystem.hoseLines) {
    if (line.sourceKind === 'truck' && line.status === 'no_water' && next.waterSystem.truckWaterLiters > 0) {
      line.status = 'connected';
      line.statusReason = undefined;
    }
  }

  const msg =
    added > 0
      ? `${nextFf.callsign} abasteceu a Viatura ABT via ${nextHyd.name} (+${added} L → ${next.waterSystem.truckWaterLiters}/${next.waterSystem.truckMaxWaterLiters} L) e ativou adutora contínua (-1 PA).`
      : `${nextFf.callsign} acoplou linha adutora do ${nextHyd.name} à Viatura ABT (reabastecimento automático por turno ativado, -1 PA).`;
  appendLog(next, msg);
  return {
    state: next,
    ok: true,
    message: msg,
    sound: 'resupply',
    fxPos: next.waterSystem.truckPos,
  };
}

/**
 * Finds the best currently reachable water source (within max hose length and unobstructed path)
 * for establishing or reconnecting a firefighter's hose line.
 * Prefers connected hydrants (unlimited water), then ABT truck with water, then ABT truck as fallback.
 */
export function findBestHoseReconnectSource(
  state: TacticalGameState,
  ffId: string,
): { sourceKind: WaterSourceKind; sourceId: string; pathLength: number; label: string } | null {
  const ff = state.firefighters.find((f) => f.id === ffId);
  if (!ff || !hasEquipment(ff, 'hose')) return null;

  const maxLen = WATER_CONFIG.hoseMaxLengthCells;
  const candidates: Array<{
    sourceKind: WaterSourceKind;
    sourceId: string;
    pathLength: number;
    label: string;
    priority: number;
  }> = [];

  for (const h of state.waterSystem.hydrants) {
    if (!h.operational || !h.connected) continue;
    const p = computeHosePath(state, h.pos, ff.pos, maxLen);
    if (p) {
      candidates.push({
        sourceKind: 'hydrant',
        sourceId: h.id,
        pathLength: p.length - 1,
        label: h.name,
        priority: 0, // Best: continuous pressurized hydrant
      });
    }
  }

  const truckPath = computeHosePath(state, state.waterSystem.truckPos, ff.pos, maxLen);
  if (truckPath) {
    candidates.push({
      sourceKind: 'truck',
      sourceId: TRUCK_SOURCE_ID,
      pathLength: truckPath.length - 1,
      label: 'Viatura ABT-04',
      priority: state.waterSystem.truckWaterLiters > 0 ? 1 : 2,
    });
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => a.priority - b.priority || a.pathLength - b.pathLength);
  const best = candidates[0];
  return {
    sourceKind: best.sourceKind,
    sourceId: best.sourceId,
    pathLength: best.pathLength,
    label: best.label,
  };
}

/**
 * Directly reconnects (or establishes) a firefighter's hose line to the best reachable active source (1 PA).
 * If no source is reachable, explains the exact cause (distance > 8 cells or closed door/rubble).
 */
export function performReconnectBestHoseLine(
  state: TacticalGameState,
  ffId: string,
): ActionResult {
  const ff = state.firefighters.find((f) => f.id === ffId);
  if (!ff) return fail(state, 'Bombeiro não encontrado.');
  if (ff.status === 'incapacitated') return fail(state, `${ff.name} está incapacitado.`);
  if (ff.ap < 1) return fail(state, 'Pontos de ação insuficientes (requer 1 PA).');
  if (!hasEquipment(ff, 'hose')) {
    return fail(state, `${ff.callsign} não possui mangueira equipada para reconectar.`);
  }

  const best = findBestHoseReconnectSource(state, ffId);
  if (best) {
    return performEstablishHoseLine(state, ffId, best.sourceKind, best.sourceId);
  }

  // Helpful diagnostic: is the firefighter adjacent to an unconnected hydrant, too far, or blocked by a closed door?
  const adjUnconnected = state.waterSystem.hydrants.find(
    (h) => h.operational && !h.connected && manhattan(ff.pos, h.pos) <= 1,
  );
  if (adjUnconnected) {
    return performConnectHydrant(state, ffId, adjUnconnected.pos);
  }

  const maxLen = WATER_CONFIG.hoseMaxLengthCells;
  const longPathToTruck = computeHosePath(state, state.waterSystem.truckPos, ff.pos, 30);
  if (longPathToTruck) {
    const dist = longPathToTruck.length - 1;
    return fail(
      state,
      `Fora de alcance para reconectar: trajeto até a ABT-04 tem ${dist} células (máx. ${maxLen}). Aproxime ${dist - maxLen} célula(s), manobre a ABT [K] ou conecte a um hidrante.`,
    );
  }

  return fail(
    state,
    `Passagem bloqueada para reconectar a mangueira: abra portas fechadas ou remova escombros entre ${ff.callsign} e a ABT-04/hidrante (máx. ${maxLen} cél.).`,
  );
}

/**
 * Unified map click handler for `'hose_line'` mode:
 * - Click ABT truck (or adjacent safe-zone tile next to truck) -> establish/reconnect hose line from truck
 * - Click unconnected hydrant -> connect hydrant (and attach hose if equipped)
 * - Click connected hydrant -> attach hose (or refill ABT if adjacent and already attached / no hose)
 * - Click firefighter's own cell or their broken hose line -> automatically reconnect to best reachable source
 */
export function performHoseLineAction(
  state: TacticalGameState,
  ffId: string,
  targetPos: GridPos,
): ActionResult {
  const ff = state.firefighters.find((f) => f.id === ffId);
  if (!ff) return fail(state, 'Bombeiro não encontrado.');

  const hydrant = getHydrantAt(state, targetPos);
  if (hydrant) {
    if (!hydrant.connected) {
      return performConnectHydrant(state, ffId, targetPos);
    }
    const existingLine = getFirefighterHoseLine(state, ffId);
    const alreadyOnThisHydrant =
      existingLine?.sourceKind === 'hydrant' &&
      existingLine.sourceId === hydrant.id &&
      existingLine.status === 'connected';

    if (
      (!hasEquipment(ff, 'hose') || alreadyOnThisHydrant) &&
      manhattan(ff.pos, hydrant.pos) <= 1 &&
      canHydrantSupplyTruck(state, hydrant)
    ) {
      return performRefillTruckFromHydrant(state, ffId, hydrant.id);
    }

    return performEstablishHoseLine(state, ffId, 'hydrant', hydrant.id);
  }

  if (isTruckAnchorTile(state, targetPos)) {
    return performEstablishHoseLine(state, ffId, 'truck', TRUCK_SOURCE_ID);
  }

  // Clicking directly on the firefighter or along their disconnected/damaged hose line reconnects automatically!
  const existingLine = getFirefighterHoseLine(state, ffId);
  const clickedSelf = posEqual(targetPos, ff.pos);
  const clickedBrokenLine =
    existingLine &&
    existingLine.status !== 'connected' &&
    existingLine.path.some((p) => posEqual(p, targetPos));
  if (hasEquipment(ff, 'hose') && (clickedSelf || clickedBrokenLine)) {
    return performReconnectBestHoseLine(state, ffId);
  }

  // Clicking the safe-zone strip immediately beside the ABT truck also connects to ABT
  const tp = state.waterSystem.truckPos;
  if (
    hasEquipment(ff, 'hose') &&
    targetPos.x === tp.x + 1 &&
    Math.abs(targetPos.y - tp.y) <= 1
  ) {
    return performEstablishHoseLine(state, ffId, 'truck', TRUCK_SOURCE_ID);
  }

  return fail(
    state,
    'Clique na Viatura ABT, em um Hidrante ou no próprio bombeiro para conectar/reconectar a linha de mangueira.',
  );
}

/**
 * Releases the firefighter's active hose line (0 PA) so they can advance freely beyond 8 cells.
 */
export function performDisconnectHoseLine(state: TacticalGameState, ffId: string): ActionResult {
  const ff = state.firefighters.find((f) => f.id === ffId);
  if (!ff) return fail(state, 'Bombeiro não encontrado.');
  const line = getFirefighterHoseLine(state, ffId);
  if (!line) return fail(state, `${ff.callsign} não possui linha de mangueira conectada.`);

  const next = cloneStateForAction(state);
  next.waterSystem.hoseLines = next.waterSystem.hoseLines.filter((l) => l.firefighterId !== ffId);
  const msg = `${ff.callsign} desacoplou a linha de mangueira (0 PA).`;
  appendLog(next, msg);
  return { state: next, ok: true, message: msg, sound: 'door', fxPos: ff.pos };
}

/**
 * Repositions the ABT fire engine along the street safe zone (x = 0, y = 2..6).
 * Updates all truck-fed hose lines and hydrant supply line feasibility cleanly.
 */
export function performPositionTruck(state: TacticalGameState, targetPos: GridPos): ActionResult {
  const maxY = Math.min(6, state.height - 2);
  if (targetPos.x !== 0 || targetPos.y < 2 || targetPos.y > maxY) {
    return fail(state, 'A viatura ABT só pode ser posicionada na faixa viária da Zona Segura (coluna esquerda).');
  }
  if (getFirefighterAt(state, targetPos)) {
    return fail(state, 'Retire o bombeiro dessa célula antes de manobrar a viatura ABT.');
  }

  const next = cloneStateForAction(state);
  next.waterSystem.truckPos = { ...targetPos };

  const alerts: string[] = [];
  for (const line of next.waterSystem.hoseLines) {
    if (line.sourceKind !== 'truck') continue;
    line.sourcePos = { ...targetPos };
    if (line.status === 'connected' || line.status === 'no_water') {
      const ff = next.firefighters.find((f) => f.id === line.firefighterId);
      if (!ff) continue;
      const newPath = computeHosePath(next, targetPos, ff.pos, line.maxLength);
      if (newPath) {
        line.path = newPath;
      } else {
        line.status = 'disconnected';
        line.statusReason = 'Manobra da ABT excedeu o comprimento da mangueira — reconecte com "Linha [H]".';
        next.waterSystem.telemetry.supplyInterruptions += 1;
        alerts.push(`Linha de ${ff.callsign} desconectada pela manobra.`);
      }
    }
  }

  for (const h of next.waterSystem.hydrants) {
    if (h.supplyingTruck && !canHydrantSupplyTruck(next, h)) {
      h.supplyingTruck = false;
      alerts.push(`Adutora do ${h.name} soltou ao afastar a ABT.`);
    }
  }

  const extra = alerts.length > 0 ? ` ${alerts.join(' ')}` : '';
  const msg = `Viatura ABT-04 reposicionada na faixa (${targetPos.x + 1}, ${targetPos.y + 1}).${extra}`;
  appendLog(next, msg);
  return {
    state: next,
    ok: true,
    message: msg,
    sound: alerts.length > 0 ? 'alarm' : 'door',
    fxPos: targetPos,
  };
}

/**
 * Applies LGE Firefighting Foam (Espuma LGE [Y]) onto a target cell.
 * Highly effective on Class B flammable liquid/fuel fires (neutralizes fuel vapors,
 * suppresses up to 3 fire levels, and establishes a 3-turn foam blanket).
 * Refuses to spray energized Class C electrical tiles to prevent electrocution.
 */
export function performFoamAttack(
  state: TacticalGameState,
  ffId: string,
  targetPos: GridPos,
): ActionResult {
  const ff = state.firefighters.find((f) => f.id === ffId);
  if (!ff) return fail(state, 'Bombeiro não encontrado.');
  if (ff.status === 'incapacitated') return fail(state, `${ff.name} está incapacitado(a).`);
  if (ff.ap < 1) return fail(state, `${ff.callsign} não possui PA suficiente.`);

  const foamLeft = state.waterSystem.foamLiters ?? FOAM_CONFIG.defaultTankLiters;
  if (foamLeft < FOAM_CONFIG.dischargeLiters) {
    return fail(state, 'Reserva de espuma LGE esgotada na ABT-04 — reabasteça ou use mangueira/extintor.');
  }

  const maxR = hasEquipment(ff, 'hose') ? getHoseRange(ff) : 1;
  if (manhattan(ff.pos, targetPos) > maxR || !hasClearLine(state, ff.pos, targetPos, maxR, 'water')) {
    return fail(state, `Alvo fora do alcance de aplicação de espuma LGE (alcance ${maxR}).`);
  }

  const rawTile = state.tiles[targetPos.y]?.[targetPos.x];
  if (!rawTile) return fail(state, 'Setor inválido para espuma LGE.');

  const fireClass = classifyTileFire(rawTile);
  if (fireClass === 'C') {
    return fail(
      state,
      'PERIGO CLASSE C: setor energizado! Desligue o quadro elétrico com Isolar [J] antes de aplicar espuma LGE.',
    );
  }

  if (rawTile.fire === 0 && !rawTile.ember && !rawTile.hazardFuel && (rawTile.gas ?? 0) === 0) {
    return fail(state, 'Não há chamas, brasas nem combustível/vapor neste setor para abafar com LGE.');
  }

  const next = cloneStateForAction(state);
  const nextFf = next.firefighters.find((f) => f.id === ffId)!;
  const tile = next.tiles[targetPos.y][targetPos.x];
  const metrics = ensureMetrics(nextFf);

  const isClassB = fireClass === 'B';
  const reduction = isClassB ? 3 : 2;
  const prevFire = tile.fire;
  tile.fire = Math.max(0, tile.fire - reduction);
  if (tile.fire === 0) {
    tile.ember = false;
  }
  tile.foamBlanketTurns = FOAM_CONFIG.blanketTurns;
  tile.cooledTurns = Math.max(tile.cooledTurns ?? 0, 2);
  if (tile.hazardFuel) {
    tile.hazardFuel = false;
    next.hazardsIsolated = (next.hazardsIsolated ?? 0) + 1;
    metrics.hazardsIsolated += 1;
  }
  if ((tile.gas ?? 0) > 0) {
    tile.gas = Math.max(0, (tile.gas ?? 0) - 2);
  }
  if (tile.smoke > 0) {
    tile.smoke = Math.max(0, tile.smoke - 1);
  }

  next.waterSystem.foamLiters = Math.max(0, foamLeft - FOAM_CONFIG.dischargeLiters);
  if (next.waterSystem.truckWaterLiters > 0) {
    const waterUsed = Math.min(next.waterSystem.truckWaterLiters, FOAM_CONFIG.waterMixLiters);
    next.waterSystem.truckWaterLiters -= waterUsed;
    next.waterSystem.telemetry.totalWaterUsedLiters += waterUsed;
    next.waterSystem.telemetry.truckWaterUsedLiters += waterUsed;
  }

  if (prevFire > tile.fire) {
    metrics.firesReduced += prevFire - tile.fire;
  }
  metrics.containmentPlaced += 1;

  nextFf.ap = Math.max(0, nextFf.ap - 1);
  nextFf.exhaustion = Math.min(100, nextFf.exhaustion + 6);
  nextFf.operationalCondition = computeFirefighterOperationalCondition(nextFf);

  const classNote = isClassB
    ? 'Classe B abafada (combustível neutralizado + manta LGE por 3 turnos)'
    : 'Manta de espuma LGE aplicada por 3 turnos';
  const msg = `${nextFf.callsign} aplicou Espuma LGE (-${FOAM_CONFIG.dischargeLiters} L): ${classNote}.`;
  appendLog(next, msg);
  if (next.operations) {
    next.operations = pushTraceDecision(next.operations, next.turn, 'tatica', msg);
  }
  const finalState = syncOrdersAndRadioAfterAction(
    state,
    recomputeVisibility(next),
    ffId,
    'fight_fire',
    targetPos,
  );

  return {
    state: finalState,
    ok: true,
    message: msg,
    sound: 'hose',
    fxPos: targetPos,
  };
}

/**
 * Uses the ABT-04 Extension Ladder (Escada ABT [G]) to climb directly to/from the 2nd floor
 * balcony landing (e.g. OC-07) or rapidly vent/access an adjacent exterior window.
 */
export function performLadderAction(
  state: TacticalGameState,
  ffId: string,
  targetPos: GridPos,
): ActionResult {
  const ff = state.firefighters.find((f) => f.id === ffId);
  if (!ff) return fail(state, 'Bombeiro não encontrado.');
  if (ff.status === 'incapacitated') return fail(state, `${ff.name} está incapacitado(a).`);
  if (ff.ap < 1) return fail(state, `${ff.callsign} não possui PA suficiente.`);

  const ladderPos = state.mission.ladderAccessPos;
  const truckPos = state.waterSystem.truckPos;

  // Case 1: Multi-story ABT ladder ascent / descent
  if (state.mission.hasSecondFloor && ladderPos) {
    const ffFloor = state.tiles[ff.pos.y][ff.pos.x].floor ?? 1;
    const canAscendFromGround =
      ffFloor !== 2 &&
      (manhattan(ff.pos, truckPos) <= 2 ||
        isSafeZoneTile(state, ff.pos) ||
        manhattan(ff.pos, ladderPos) === 1);
    const onLadderBalcony = ffFloor === 2 && manhattan(ff.pos, ladderPos) <= 1;

    if (canAscendFromGround && posEqual(targetPos, ladderPos)) {
      if (getFirefighterAt(state, ladderPos)) {
        return fail(state, 'Patamar da escada ABT no 2º pavimento está ocupado.');
      }
      const next = cloneStateForAction(state);
      const nextFf = next.firefighters.find((f) => f.id === ffId)!;
      nextFf.pos = { ...ladderPos };
      nextFf.ap = Math.max(0, nextFf.ap - 1);
      nextFf.exhaustion = Math.min(100, nextFf.exhaustion + 8);
      nextFf.operationalCondition = computeFirefighterOperationalCondition(nextFf);
      if (nextFf.carryingId && nextFf.carryingKind === 'victim') {
        const v = next.pois.find((p) => p.id === nextFf.carryingId);
        if (v) v.pos = { ...ladderPos };
      }
      const msg = `${nextFf.callsign} subiu pela escada estendida da ABT-04 até o 2º pavimento.`;
      appendLog(next, msg);
      if (next.operations) {
        next.operations = pushTraceDecision(next.operations, next.turn, 'tatica', msg);
      }
      const finalState = syncOrdersAndRadioAfterAction(
        state,
        recomputeVisibility(next),
        ffId,
        'move',
        ladderPos,
      );
      return {
        state: finalState,
        ok: true,
        message: msg,
        sound: 'ladder',
        fxPos: ladderPos,
      };
    }

    const targetFloor = state.tiles[targetPos.y]?.[targetPos.x]?.floor ?? 1;
    const isValidGroundLanding =
      isSafeZoneTile(state, targetPos) ||
      (targetFloor !== 2 && manhattan(targetPos, ladderPos) === 1);
    if (onLadderBalcony && isValidGroundLanding) {
      if (getFirefighterAt(state, targetPos)) {
        return fail(state, 'Ponto de desembarque junto à ABT está ocupado.');
      }
      const next = cloneStateForAction(state);
      const nextFf = next.firefighters.find((f) => f.id === ffId)!;
      nextFf.pos = { ...targetPos };
      nextFf.ap = Math.max(0, nextFf.ap - 1);
      nextFf.exhaustion = Math.min(100, nextFf.exhaustion + 6);
      nextFf.operationalCondition = computeFirefighterOperationalCondition(nextFf);

      let rescueSuffix = '';
      if (nextFf.carryingId && nextFf.carryingKind === 'victim') {
        const v = next.pois.find((p) => p.id === nextFf.carryingId);
        if (v) {
          v.pos = { ...targetPos };
          v.carriedBy = null;
          v.rescued = true;
          nextFf.carryingId = null;
          nextFf.carryingKind = null;
          ensureMetrics(nextFf).victimsRescued += 1;
          rescueSuffix = ` Vítima ${v.name} evacuada com segurança pela escada!`;
        }
      }

      const msg = `${nextFf.callsign} desceu pela escada ABT-04 até a Zona Segura.${rescueSuffix}`;
      appendLog(next, msg);
      if (next.operations) {
        next.operations = pushTraceDecision(next.operations, next.turn, 'tatica', msg);
      }
      return {
        state: recomputeVisibility(next),
        ok: true,
        message: msg,
        sound: rescueSuffix ? 'rescue' : 'ladder',
        fxPos: targetPos,
      };
    }
  }

  // Case 2: Exterior window rapid ladder access / ventilation
  if (manhattan(ff.pos, targetPos) === 1) {
    const edge = getEdge(state.edges, ff.pos, targetPos);
    if (edge?.kind === 'window' && edge.isExterior && edge.windowState === 'closed') {
      const next = cloneStateForAction(state);
      const nextFf = next.firefighters.find((f) => f.id === ffId)!;
      const nextEdge = getEdge(next.edges, ff.pos, targetPos)!;
      nextEdge.windowState = 'open';
      nextFf.ap = Math.max(0, nextFf.ap - 1);
      ensureMetrics(nextFf).accessesBreached += 1;
      const msg = `${nextFf.callsign} posicionou escada de gancho e abriu janela externa para acesso e ventilação.`;
      appendLog(next, msg);
      if (next.operations) {
        next.operations = pushTraceDecision(next.operations, next.turn, 'tatica', msg);
      }
      return {
        state: recomputeVisibility(next),
        ok: true,
        message: msg,
        sound: 'ladder',
        fxPos: targetPos,
      };
    }
  }

  return fail(
    state,
    state.mission.hasSecondFloor
      ? 'Aproxime-se da viatura ABT-04 ou do patamar do 2º andar para usar a Escada ABT [G].'
      : 'Aproxime-se de uma janela externa fechada para posicionar a Escada ABT [G].',
  );
}



