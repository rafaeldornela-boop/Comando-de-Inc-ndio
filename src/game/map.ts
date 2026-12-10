import { Edge, Firefighter, GridPos, TacticalGameState, Tile } from './types';

export const CARDINAL_DIRS: GridPos[] = [
  { x: 0, y: -1 },
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
];

export function posEqual(a: GridPos, b: GridPos): boolean {
  return a.x === b.x && a.y === b.y;
}

export function posKey(pos: GridPos): string {
  return `${pos.x},${pos.y}`;
}

export function manhattan(a: GridPos, b: GridPos): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

export function inBounds(state: Pick<TacticalGameState, 'width' | 'height'>, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < state.width && y < state.height;
}

/**
 * Canonical edge key between two orthogonally adjacent tiles.
 */
export function edgeKey(a: GridPos, b: GridPos): string {
  if (a.x < b.x || (a.x === b.x && a.y < b.y)) {
    return `${a.x},${a.y}|${b.x},${b.y}`;
  }
  return `${b.x},${b.y}|${a.x},${a.y}`;
}

export function getEdge(edges: Record<string, Edge>, a: GridPos, b: GridPos): Edge | undefined {
  return edges[edgeKey(a, b)];
}

export function getTile(state: Pick<TacticalGameState, 'tiles' | 'width' | 'height'>, pos: GridPos): Tile | null {
  if (!inBounds(state, pos.x, pos.y)) return null;
  return state.tiles[pos.y][pos.x];
}

export function isEdgePassableForMovement(edge: Edge | undefined): boolean {
  if (!edge || edge.kind === 'open') return true;
  if (edge.kind === 'wall') return edge.wallDamage >= 2;
  if (edge.kind === 'door') return edge.doorState === 'open' || edge.doorState === 'breached';
  if (edge.kind === 'window') return edge.windowState === 'open' || edge.windowState === 'broken';
  return false;
}

export function isEdgeBlockingSight(edge: Edge | undefined): boolean {
  if (!edge || edge.kind === 'open') return false;
  if (edge.kind === 'wall') return edge.wallDamage < 2;
  if (edge.kind === 'door') return edge.doorState === 'closed' || edge.doorState === 'locked';
  if (edge.kind === 'window') return false; // Windows allow looking through
  return false;
}

export function isEdgeBlockingWater(edge: Edge | undefined): boolean {
  if (!edge || edge.kind === 'open') return false;
  if (edge.kind === 'wall') return edge.wallDamage < 2;
  if (edge.kind === 'door') return edge.doorState === 'closed' || edge.doorState === 'locked';
  if (edge.kind === 'window') return edge.windowState === 'closed';
  return false;
}

export function isEdgeVenting(edge: Edge | undefined): boolean {
  if (!edge || edge.kind === 'open') return true;
  if (edge.kind === 'wall') return edge.wallDamage >= 2;
  if (edge.kind === 'door') return edge.doorState === 'open' || edge.doorState === 'breached';
  if (edge.kind === 'window') return edge.windowState === 'open' || edge.windowState === 'broken';
  return false;
}

export function isSafeZoneTile(state: TacticalGameState, pos: GridPos): boolean {
  return state.mission.safeZoneTiles.some((t) => posEqual(t, pos));
}

export function isResupplyTile(state: TacticalGameState, pos: GridPos): boolean {
  if (state.waterSystem?.truckPos && manhattan(pos, state.waterSystem.truckPos) <= 2 && pos.x <= 1) {
    return true;
  }
  return state.mission.resupplyTiles.some((t) => posEqual(t, pos));
}

export function getFirefighterAt(state: TacticalGameState, pos: GridPos, excludeId?: string): Firefighter | undefined {
  return state.firefighters.find(
    (ff) => ff.id !== excludeId && posEqual(ff.pos, pos) && ff.status !== 'incapacitated',
  );
}

/**
 * Step AP cost from an adjacent tile `from` to `to` for a given firefighter.
 * Returns null if the step cannot be taken.
 */
export function getStepApCost(
  state: TacticalGameState,
  ff: Firefighter,
  from: GridPos,
  to: GridPos,
): number | null {
  if (!inBounds(state, to.x, to.y)) return null;
  if (manhattan(from, to) !== 1) return null;

  const edge = getEdge(state.edges, from, to);
  if (!isEdgePassableForMovement(edge)) return null;

  const dest = state.tiles[to.y][to.x];
  if (dest.rubble) return null;
  // Cannot walk straight into roaring level-3 inferno
  if (dest.fire >= 3) return null;

  // Carrying someone slows movement down
  const isCarrying = ff.carryingId !== null;
  let cost = 1;

  if (isCarrying) {
    const carriedVictim =
      ff.carryingKind === 'victim'
        ? state.pois.find((p) => p.id === ff.carryingId)
        : undefined;
    // Paramedic specialty, fast_extract/aph_rapid_evac perks, or APH transport preparation move efficiently
    cost =
      ff.specialty === 'paramedic' ||
      ff.perks?.includes('fast_extract') ||
      ff.perks?.includes('aph_rapid_evac') ||
      Boolean(carriedVictim?.transportPrepared)
        ? 1
        : 2;
    // Cannot climb through windows while carrying a victim
    if (edge?.kind === 'window') return null;
  } else if (edge?.kind === 'window') {
    // Cannot pull an escorted civilian through a window
    if (ff.escortingVictimId) return null;
    cost = 2;
  }

  // Entering active fire (level 2) costs extra effort
  if (dest.fire === 2) {
    cost += 1;
  }

  return cost;
}

export interface ReachableNode {
  pos: GridPos;
  cost: number;
  path: GridPos[];
}

/**
 * Computes all tiles reachable by a firefighter with their remaining AP using Dijkstra.
 */
export function computeReachableTiles(
  state: TacticalGameState,
  ff: Firefighter,
): Map<string, ReachableNode> {
  const result = new Map<string, ReachableNode>();
  if (ff.status === 'incapacitated' || ff.ap <= 0) return result;

  const dist = new Map<string, number>();
  const parent = new Map<string, GridPos | null>();
  const startKey = posKey(ff.pos);
  dist.set(startKey, 0);
  parent.set(startKey, null);

  const queue: Array<{ pos: GridPos; cost: number }> = [{ pos: ff.pos, cost: 0 }];

  while (queue.length > 0) {
    queue.sort((a, b) => a.cost - b.cost);
    const current = queue.shift()!;
    const cKey = posKey(current.pos);
    if (current.cost > (dist.get(cKey) ?? Infinity)) continue;

    for (const dir of CARDINAL_DIRS) {
      const next: GridPos = { x: current.pos.x + dir.x, y: current.pos.y + dir.y };
      const stepCost = getStepApCost(state, ff, current.pos, next);
      if (stepCost === null) continue;

      const nextCost = current.cost + stepCost;
      if (nextCost > ff.ap) continue;

      const nKey = posKey(next);
      if (nextCost < (dist.get(nKey) ?? Infinity)) {
        dist.set(nKey, nextCost);
        parent.set(nKey, current.pos);
        queue.push({ pos: next, cost: nextCost });
      }
    }
  }

  // Build paths and disallow stopping on top of another active firefighter
  for (const [k, cost] of dist.entries()) {
    if (cost === 0) continue;
    const [x, y] = k.split(',').map(Number);
    const pos = { x, y };
    if (getFirefighterAt(state, pos, ff.id)) continue;

    const path: GridPos[] = [];
    let cursor: GridPos | null = pos;
    while (cursor && !posEqual(cursor, ff.pos)) {
      path.unshift(cursor);
      cursor = parent.get(posKey(cursor)) ?? null;
    }
    result.set(k, { pos, cost, path });
  }

  return result;
}

/**
 * Checks straight or clear orthogonal/diagonal line of sight for hose spray or vision.
 * For hose (blockByWater = true), only orthogonal or 1-step diagonal with open passage.
 */
export function hasClearLine(
  state: TacticalGameState,
  from: GridPos,
  to: GridPos,
  maxRange: number,
  mode: 'sight' | 'water',
): boolean {
  if (posEqual(from, to)) return true;
  const dist = manhattan(from, to);
  if (dist > maxRange) return false;

  // Orthogonal trace
  if (from.x === to.x || from.y === to.y) {
    const dx = Math.sign(to.x - from.x);
    const dy = Math.sign(to.y - from.y);
    let cx = from.x;
    let cy = from.y;
    let steps = 0;

    while (cx !== to.x || cy !== to.y) {
      const nx = cx + dx;
      const ny = cy + dy;
      const edge = getEdge(state.edges, { x: cx, y: cy }, { x: nx, y: ny });
      if (mode === 'sight' && isEdgeBlockingSight(edge)) return false;
      if (mode === 'water' && isEdgeBlockingWater(edge)) return false;

      cx = nx;
      cy = ny;
      steps += 1;

      // Dense smoke blocks vision beyond the first smoked tile
      if (mode === 'sight' && (cx !== to.x || cy !== to.y)) {
        const midTile = state.tiles[cy][cx];
        if (midTile.smoke >= 2 && steps >= 1) return false;
      }
    }
    return true;
  }

  // For water mode, allow only orthogonal lines (up to range 2) for clean tactical readability
  if (mode === 'water') return false;

  // For sight mode: check both L-shaped stepped paths (supercover-lite for grid rooms)
  const tryLPath = (horizontalFirst: boolean): boolean => {
    let cx = from.x;
    let cy = from.y;
    const stepX = Math.sign(to.x - from.x);
    const stepY = Math.sign(to.y - from.y);

    const walk = (dx: number, dy: number, count: number): boolean => {
      for (let i = 0; i < count; i++) {
        const nx = cx + dx;
        const ny = cy + dy;
        const edge = getEdge(state.edges, { x: cx, y: cy }, { x: nx, y: ny });
        if (isEdgeBlockingSight(edge)) return false;
        cx = nx;
        cy = ny;
        if ((cx !== to.x || cy !== to.y) && state.tiles[cy][cx].smoke >= 2) {
          return false;
        }
      }
      return true;
    };

    if (horizontalFirst) {
      return walk(stepX, 0, Math.abs(to.x - from.x)) && walk(0, stepY, Math.abs(to.y - from.y));
    }
    return walk(0, stepY, Math.abs(to.y - from.y)) && walk(stepX, 0, Math.abs(to.x - from.x));
  };

  return tryLPath(true) || tryLPath(false);
}

export function getRoomById(state: TacticalGameState, roomId: string) {
  return state.mission.rooms.find((r) => r.id === roomId);
}
