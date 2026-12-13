import {
  ReplayEdgeSnapshot,
  ReplayFirefighterSnapshot,
  ReplayMapMeta,
  ReplayTileCell,
  ReplayVictimSnapshot,
  TacticalGameState,
  TacticalReplayFrame,
  TurnEvent,
} from './types';

export const MAX_REPLAY_FRAMES = 60;

export function buildReplayMapMeta(state: TacticalGameState): ReplayMapMeta {
  return {
    missionId: state.mission.id,
    missionTitle: state.mission.title,
    occurrenceCode: state.mission.occurrenceCode,
    width: state.width,
    height: state.height,
    rooms: state.mission.rooms.map((r) => ({ ...r, labelPos: { ...r.labelPos } })),
    safeZoneTiles: state.mission.safeZoneTiles.map((p) => ({ ...p })),
    hasSecondFloor: state.mission.hasSecondFloor,
  };
}

/**
 * Captures a compact, JSON-serializable tactical frame of the current board state
 * for post-operation turn-by-turn replay visualization.
 */
export function captureReplayFrame(
  state: TacticalGameState,
  labelOverride?: string,
  eventsOverride?: TurnEvent[],
): TacticalReplayFrame {
  const tiles: ReplayTileCell[] = [];
  let activeFires = 0;
  let activeSmoke = 0;

  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) {
      const t = state.tiles[y][x];
      if (t.fire > 0) activeFires += 1;
      if (t.smoke > 0) activeSmoke += 1;
      tiles.push({
        x: t.x,
        y: t.y,
        roomId: t.roomId,
        roomType: t.roomType,
        fire: t.fire,
        ember: t.ember,
        smoke: t.smoke,
        gas: t.gas ?? 0,
        rubble: t.rubble,
        electrified: Boolean(t.electrified),
        protectedTurns: t.protectedTurns ?? 0,
        foamBlanketTurns: t.foamBlanketTurns ?? 0,
        floor: t.floor,
      });
    }
  }

  const edges: ReplayEdgeSnapshot[] = Object.values(state.edges)
    .filter((e) => e.kind !== 'open')
    .map((e) => ({
      key: e.key,
      a: { ...e.a },
      b: { ...e.b },
      kind: e.kind,
      wallDamage: e.wallDamage,
      isExterior: e.isExterior,
      doorState: e.doorState,
      windowState: e.windowState,
    }));

  const firefighters: ReplayFirefighterSnapshot[] = state.firefighters.map((ff) => ({
    id: ff.id,
    number: ff.number,
    callsign: ff.callsign,
    name: ff.name,
    x: ff.pos.x,
    y: ff.pos.y,
    accentColor: ff.accentColor,
    status: ff.status,
    carrying: Boolean(ff.carryingId),
    escorting: Boolean(ff.escortingVictimId),
    health: Math.round(ff.health),
    air: Math.round(ff.air),
  }));

  const victimsAll = state.pois.filter((p) => p.kind === 'victim');
  const victims: ReplayVictimSnapshot[] = victimsAll.map((v) => ({
    id: v.id,
    name: v.name,
    x: v.pos.x,
    y: v.pos.y,
    revealed: v.revealed,
    thermalIdentified: v.thermalIdentified,
    rescued: v.rescued,
    lost: v.lost,
    carriedBy: v.carriedBy,
    escortedBy: v.escortedBy ?? null,
  }));

  const victimsRescued = victimsAll.filter((v) => v.rescued).length;
  const victimsLost = victimsAll.filter((v) => v.lost).length;
  const structuralIntegrityPct = Math.max(
    0,
    Math.min(100, Math.round((state.structuralIntegrity / Math.max(1, state.maxStructuralIntegrity)) * 100)),
  );

  const sourceEvents = eventsOverride ?? state.lastTurnEvents;
  const eventsSummary =
    sourceEvents.length > 0
      ? sourceEvents.slice(0, 4).map((e) => `${e.label}: ${e.detail}`)
      : state.turn === 1
        ? [`Chegada da guarnição — ${state.mission.title}.`]
        : ['Ambiente estabilizado sem novos eventos críticos neste ciclo.'];

  const label =
    labelOverride ??
    (state.turn === 1 ? 'Turno 01 · Chegada' : `Turno ${String(state.turn).padStart(2, '0')}`);

  return {
    turn: state.turn,
    label,
    structuralIntegrityPct,
    activeFires,
    activeSmoke,
    victimsRescued,
    victimsTotal: victimsAll.length,
    victimsLost,
    truckWaterLiters: Math.round(state.waterSystem.truckWaterLiters),
    truckPos: { ...state.waterSystem.truckPos },
    windLabel: state.wind?.label,
    tiles,
    edges,
    firefighters,
    victims,
    eventsSummary,
  };
}

/**
 * Appends a replay frame to an existing frame list while capping total frames safely.
 */
export function appendReplayFrame(
  existing: TacticalReplayFrame[] | undefined,
  frame: TacticalReplayFrame,
): TacticalReplayFrame[] {
  const base = existing ? [...existing] : [];
  base.push(frame);
  if (base.length <= MAX_REPLAY_FRAMES) {
    return base;
  }
  // Always keep frame 0 (initial state) and the most recent (MAX_REPLAY_FRAMES - 1) frames
  return [base[0], ...base.slice(base.length - (MAX_REPLAY_FRAMES - 1))];
}
