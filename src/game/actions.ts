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
import { createReinforcementFirefighter } from './missions';
import {
  ActionMode,
  ActionResult,
  EquipmentKind,
  Firefighter,
  FirefighterActionMetrics,
  GridPos,
  TacticalGameState,
} from './types';
import { recomputeVisibility } from './visibility';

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
  if (ff.status === 'incapacitated' || ff.ap <= 0) return [];
  const targets: GridPos[] = [];

  if (mode === 'move') {
    const reachable = computeReachableTiles(state, ff);
    for (const node of reachable.values()) {
      targets.push(node.pos);
    }
    return targets;
  }

  if (mode === 'hose') {
    if (!hasEquipment(ff, 'hose') || ff.ap < 1) return [];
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
    const maxR = hasHose ? getHoseRange(ff) : 1;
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
      if (canBreachEdge || canClearRubble) {
        targets.push(p);
      }
    }
    // Also allow clearing rubble on own tile if any
    if (state.tiles[ff.pos.y][ff.pos.x].rubble) {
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
    if (ff.carryingId) {
      // Can drop on own tile or adjacent safe/passable tile
      targets.push({ ...ff.pos });
      return targets;
    }
    for (const poi of state.pois) {
      if (poi.kind === 'victim' && poi.revealed && !poi.rescued && !poi.lost && !poi.carriedBy) {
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
  nextFf.pos = { ...dest };
  nextFf.ap = Math.max(0, nextFf.ap - node.cost);

  // Move carried victim or firefighter along with carrier
  let rescueMsg = '';
  if (nextFf.carryingId && nextFf.carryingKind === 'victim') {
    const victim = next.pois.find((p) => p.id === nextFf.carryingId);
    if (victim) {
      victim.pos = { ...dest };
      // Automatic rescue when stepping into Safe Zone!
      if (isSafeZoneTile(next, dest)) {
        victim.rescued = true;
        victim.carriedBy = null;
        nextFf.carryingId = null;
        nextFf.carryingKind = null;
        ensureMetrics(nextFf).victimsRescued += 1;
        rescueMsg = ` ${victim.name} entregue em segurança na Zona Segura!`;
      }
    }
  } else if (nextFf.carryingId && nextFf.carryingKind === 'firefighter') {
    const downed = next.firefighters.find((f) => f.id === nextFf.carryingId);
    if (downed) {
      downed.pos = { ...dest };
      if (isSafeZoneTile(next, dest)) {
        downed.health = Math.max(downed.health, 40);
        downed.status = 'injured';
        downed.maxAp = 3;
        nextFf.carryingId = null;
        nextFf.carryingKind = null;
        ensureMetrics(nextFf).victimsRescued += 1;
        rescueMsg = ` ${downed.name} retirado para a Zona Segura e estabilizado!`;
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
      }
      rescueMsg += poiHere.kind === 'victim'
        ? ` Vítima localizada: ${poiHere.name}!`
        : ` Alarme falso verificado (${poiHere.name}).`;
    }
  }

  const room = next.mission.rooms.find((r) => r.id === destTile.roomId);
  const msg = `${nextFf.callsign} deslocou-se para ${room?.name ?? 'área'} (-${node.cost} PA).${rescueMsg}`;
  appendLog(next, msg);
  const withVis = recomputeVisibility(next);
  return {
    state: withVis,
    ok: true,
    message: msg,
    sound: rescueMsg.includes('segurança') ? 'rescue' : 'step',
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
      nextTile.ember =
        !hasOverhaul && tool === 'hose' && prevLevel >= 3 && nextFf.specialty !== 'firefighting';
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
        ? `${nextFf.callsign} abateu chamas com ${nextItem.shortName} (brasas residuais permanecem).${shockNote}`
        : `${nextFf.callsign} extinguiu o foco de incêndio com ${nextItem.shortName}!${shockNote}`;
    } else {
      msg = `${nextFf.callsign} reduziu as chamas de Nv.${prevLevel} para Nv.${nextTile.fire} com ${nextItem.shortName}.${shockNote}`;
    }
  } else {
    nextTile.ember = false;
    nextTile.smoke = Math.max(0, nextTile.smoke - 1);
    metrics.embersCleared += 1;
    if (hasOverhaul) {
      nextFf.heat = Math.max(0, nextFf.heat - 10);
    }
    msg = `${nextFf.callsign} eliminou foco de reignição (rescaldo completo).${shockNote}`;
  }

  appendLog(next, msg);
  return {
    state: recomputeVisibility(next),
    ok: true,
    message: msg,
    sound: shockNote ? 'alarm' : tool === 'hose' ? 'hose' : 'extinguisher',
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
  const maxRange = hasHose ? getHoseRange(ff) : 1;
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

  if (!hasHose) {
    const ext = nextFf.equipment.find((e) => e.kind === 'extinguisher' && (e.charges ?? 0) > 0);
    if (ext && ext.charges !== undefined) ext.charges = Math.max(0, ext.charges - 1);
  }

  const hasMasterLine = Boolean(nextFf.perks?.includes('comb_master_line'));
  const turns = (nextFf.perks?.includes('veteran_hose') ? 2 : 1) + (hasMasterLine ? 2 : 0);
  nextTile.protectedTurns = Math.max(nextTile.protectedTurns ?? 0, turns);
  nextTile.ember = false;
  if (nextTile.fire > 0) {
    nextTile.fire = Math.max(0, nextTile.fire - (hasMasterLine ? 2 : 1));
  }
  ensureMetrics(nextFf).containmentPlaced += 1;

  const msg = `${nextFf.callsign} estabeleceu Linha de Contenção por ${turns} turno(s) — bloqueia avanço do fogo (-1 PA).`;
  appendLog(next, msg);
  return {
    state: recomputeVisibility(next),
    ok: true,
    message: msg,
    sound: 'hose',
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
    appendLog(next, msg);
    return { state: recomputeVisibility(next), ok: true, message: msg, sound: 'door', fxPos: target };
  }

  // 2. Gas Valve Shutoff
  if (tile.gasValve && !tile.gasValveClosed) {
    nextFf.ap -= 1;
    nextTile.gasValveClosed = true;
    nextTile.gas = 0;
    next.hazardsIsolated = (next.hazardsIsolated ?? 0) + 1;
    ensureMetrics(nextFf).hazardsIsolated += 1;
    const fullPurge = nextFf.specialty === 'hazmat' || hasHazContainment;
    // Reduce or fully purge gas across the same room
    for (let y = 0; y < next.height; y++) {
      for (let x = 0; x < next.width; x++) {
        if (next.tiles[y][x].roomId === nextTile.roomId) {
          next.tiles[y][x].gas = fullPurge ? 0 : Math.max(0, (next.tiles[y][x].gas ?? 0) - 1);
        }
      }
    }
    const bonusNote = applyHazBonusAp();
    const msg = fullPurge
      ? `${nextFf.callsign} fechou o Registro de Gás e purgou toda a nuvem do cômodo (-1 PA).${bonusNote}`
      : `${nextFf.callsign} fechou o Registro de Gás! Vazamento estancado e risco de explosão reduzido (-1 PA).${bonusNote}`;
    appendLog(next, msg);
    return { state: recomputeVisibility(next), ok: true, message: msg, sound: 'door', fxPos: target };
  }

  // 3. Neutralize / cool unignited hazardous fuel drum/tank
  if (tile.hazardFuel && tile.fire === 0) {
    nextFf.ap -= 1;
    nextTile.hazardFuel = false;
    next.hazardsIsolated = (next.hazardsIsolated ?? 0) + 1;
    ensureMetrics(nextFf).hazardsIsolated += 1;
    const bonusNote = applyHazBonusAp();
    const msg = `${nextFf.callsign} isolou e resfriou o material inflamável, eliminando risco de flashover (-1 PA).${bonusNote}`;
    appendLog(next, msg);
    return { state: recomputeVisibility(next), ok: true, message: msg, sound: 'extinguisher', fxPos: target };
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
  if (nextEdge.kind === 'door') {
    nextEdge.doorState = nextEdge.doorState === 'closed' ? 'open' : 'closed';
    msg =
      nextEdge.doorState === 'open'
        ? `${nextFf.callsign} abriu a porta (-1 PA).`
        : `${nextFf.callsign} fechou a porta para conter fumaça e chamas (-1 PA).`;
  } else if (nextEdge.kind === 'window') {
    nextEdge.windowState = nextEdge.windowState === 'closed' ? 'open' : 'closed';
    msg =
      nextEdge.windowState === 'open'
        ? `${nextFf.callsign} abriu a janela para ventilação e acesso (-1 PA).`
        : `${nextFf.callsign} fechou a janela (-1 PA).`;
  }

  appendLog(next, msg);
  return {
    state: recomputeVisibility(next),
    ok: true,
    message: msg,
    sound: 'door',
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

  // Clear rubble first if reachable
  if (targetTile.rubble && (dist === 0 || !getEdge(next.edges, ff.pos, targetPos) || getEdge(next.edges, ff.pos, targetPos)?.kind === 'open' || getEdge(next.edges, ff.pos, targetPos)?.doorState === 'open' || getEdge(next.edges, ff.pos, targetPos)?.doorState === 'breached')) {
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
    return { state: recomputeVisibility(next), ok: true, message: msg, sound: 'breach', fxPos: targetPos };
  }

  if (dist !== 1) return fail(state, 'Selecione uma porta trancada, janela, parede interna ou escombros adjacentes.');

  const key = edgeKey(ff.pos, targetPos);
  const edge = next.edges[key];
  if (!edge) return fail(state, 'Nenhum obstáculo para arrombar nessa direção.');

  if (edge.kind === 'door' && (edge.doorState === 'locked' || edge.doorState === 'closed')) {
    edge.doorState = 'breached';
    nextFf.ap -= cost;
    ensureMetrics(nextFf).accessesBreached += 1;
    const msg = `${nextFf.callsign} arrombou a porta trancada (-${cost} PA)!`;
    appendLog(next, msg);
    return { state: recomputeVisibility(next), ok: true, message: msg, sound: 'breach', fxPos: targetPos };
  }

  if (edge.kind === 'window' && edge.windowState === 'closed') {
    edge.windowState = 'broken';
    nextFf.ap -= cost;
    ensureMetrics(nextFf).accessesBreached += 1;
    const msg = `${nextFf.callsign} rompeu a janela para ventilação e acesso alternativo (-${cost} PA).`;
    appendLog(next, msg);
    return { state: recomputeVisibility(next), ok: true, message: msg, sound: 'breach', fxPos: targetPos };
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
    const msg = `${nextFf.callsign} rompeu a divisória interna criando acesso alternativo (-${cost} PA).`;
    appendLog(next, msg);
    return { state: recomputeVisibility(next), ok: true, message: msg, sound: 'breach', fxPos: targetPos };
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
    }
    msg =
      poi.kind === 'victim'
        ? `${nextFf.callsign} localizou ${poi.name}! (${poi.health}% vitalidade — preste APH ou transporte).`
        : `${nextFf.callsign} verificou o ponto suspeito: alarme falso (${poi.name}).`;
  } else {
    const room = next.mission.rooms.find((r) => r.id === next.tiles[targetPos.y][targetPos.x].roomId);
    msg = `${nextFf.callsign} inspecionou ${room?.name ?? 'cômodo'} e mapeou perigos próximos (-1 PA).`;
  }

  appendLog(next, msg);
  return { state: recomputeVisibility(next), ok: true, message: msg, sound: 'inspect', fxPos: targetPos };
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
  return { state: recomputeVisibility(next), ok: true, message: msg, sound: 'thermal', fxPos: centerPos };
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
    (f) => f.id !== ffId && posEqual(f.pos, targetPos) && (f.status !== 'operational' || f.health < 90),
  );
  if (other) {
    nextFf.ap -= 1;
    const baseHeal = nextFf.specialty === 'paramedic' || hasEquipment(nextFf, 'medkit') ? 40 : 22;
    const heal = baseHeal + (hasTriage ? 15 : 0) + (hasFieldStab ? 15 : 0);
    other.health = Math.min(100, other.health + heal);
    other.heat = Math.max(0, other.heat - 25);
    other.exhaustion = Math.max(0, other.exhaustion - 25);
    if (other.status === 'incapacitated' && other.health >= 20) {
      other.status = 'injured';
      other.maxAp = 3;
      other.ap = Math.max(other.ap, 1);
    } else if (other.health > 45 && other.exhaustion < 80) {
      other.status = 'operational';
      other.maxAp = other.perks?.includes('tactical_ap') ? 5 : 4;
    }
    ensureMetrics(nextFf).victimsStabilized += 1;
    const msg = `${nextFf.callsign} prestou socorro a ${other.callsign} (+${heal} HP, estado: ${other.status === 'operational' ? 'Operacional' : 'Ferido'}).`;
    appendLog(next, msg);
    return { state: recomputeVisibility(next), ok: true, message: msg, sound: 'medkit', fxPos: targetPos };
  }

  // Priority 2: Stabilize a revealed victim
  const victim = next.pois.find(
    (p) => p.kind === 'victim' && p.revealed && !p.rescued && !p.lost && posEqual(p.pos, targetPos),
  );
  if (victim) {
    nextFf.ap -= 1;
    const baseHeal = nextFf.specialty === 'paramedic' || hasEquipment(nextFf, 'medkit') ? 30 : 15;
    const heal =
      baseHeal +
      (nextFf.perks?.includes('fast_extract') ? 15 : 0) +
      (hasTriage ? 15 : 0);
    victim.health = Math.min(100, victim.health + heal);
    victim.stabilized = true;
    ensureMetrics(nextFf).victimsStabilized += 1;
    const msg = `${nextFf.callsign} prestou atendimento inicial a ${victim.name} (estabilizada, ${victim.health}% vitalidade).`;
    appendLog(next, msg);
    return { state: next, ok: true, message: msg, sound: 'medkit', fxPos: targetPos };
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

  // Drop if currently carrying
  if (nextFf.carryingId) {
    if (!posEqual(nextFf.pos, targetPos)) {
      return fail(state, 'Clique na sua própria posição para pousar a pessoa transportada.');
    }
    nextFf.ap -= 1;
    if (nextFf.carryingKind === 'victim') {
      const victim = next.pois.find((p) => p.id === nextFf.carryingId);
      if (victim) {
        victim.carriedBy = null;
        victim.pos = { ...nextFf.pos };
        if (isSafeZoneTile(next, nextFf.pos)) {
          victim.rescued = true;
          ensureMetrics(nextFf).victimsRescued += 1;
        }
      }
    }
    const rescuedNow = isSafeZoneTile(next, nextFf.pos);
    nextFf.carryingId = null;
    nextFf.carryingKind = null;
    const msg = rescuedNow
      ? `${nextFf.callsign} concluiu o resgate na Zona Segura!`
      : `${nextFf.callsign} pousou a pessoa transportada no local (-1 PA).`;
    appendLog(next, msg);
    return { state: next, ok: true, message: msg, sound: rescuedNow ? 'rescue' : 'pickup', fxPos: targetPos };
  }

  if (manhattan(nextFf.pos, targetPos) > 1 || !hasClearLine(next, nextFf.pos, targetPos, 1, 'water')) {
    return fail(state, 'Aproxime-se da vítima com acesso livre para transportá-la.');
  }

  // Pick up revealed victim
  const victim = next.pois.find(
    (p) => p.kind === 'victim' && p.revealed && !p.rescued && !p.lost && !p.carriedBy && posEqual(p.pos, targetPos),
  );
  if (victim) {
    nextFf.ap -= 1;
    nextFf.carryingId = victim.id;
    nextFf.carryingKind = 'victim';
    victim.carriedBy = nextFf.id;
    victim.pos = { ...nextFf.pos };
    const msg = `${nextFf.callsign} iniciou o transporte de ${victim.name} (movimento mais lento — leve à Zona Segura).`;
    appendLog(next, msg);
    return { state: next, ok: true, message: msg, sound: 'pickup', fxPos: targetPos };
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
    return { state: next, ok: true, message: msg, sound: 'pickup', fxPos: targetPos };
  }

  return fail(state, 'Nenhuma vítima revelada ou colega incapacitado para carregar.');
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
  for (const eq of nextFf.equipment) {
    if (eq.maxCharges !== undefined) {
      eq.charges = eq.maxCharges;
    }
  }
  const msg = `${nextFf.callsign} reabasteceu cilindro de ar (100%) e recarregou equipamentos na viatura ABT (-1 PA).`;
  appendLog(next, msg);
  return { state: next, ok: true, message: msg, sound: 'resupply', fxPos: nextFf.pos };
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

  const msg = `${nextFf.callsign} transferiu ${item.name} para ${nextPartner.callsign} (-1 PA).`;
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
  appendLog(next, msg);
  return {
    state: recomputeVisibility(next),
    ok: true,
    message: msg,
    sound: 'support',
    fxPos: spawnPos,
  };
}

