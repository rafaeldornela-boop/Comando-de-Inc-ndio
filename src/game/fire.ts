import { CARDINAL_DIRS, getEdge, inBounds, isEdgeVenting } from './map';
import { advanceWindForTurn, getWindSpreadBonus } from './tacticalDepth';
import { CombustibleType, Edge, GridPos, TacticalGameState, Tile, TurnEvent } from './types';

/**
 * Mulberry32 deterministic PRNG so simulation is predictable, testable, and still surprising.
 */
export function nextRand(rngState: number): { value: number; nextState: number } {
  let t = (rngState + 0x6d2b79f5) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return { value, nextState: (rngState + 0x6d2b79f5) | 0 };
}

function combustibleSpreadBonus(combustible: CombustibleType): number {
  switch (combustible) {
    case 'none':
      return -0.5;
    case 'low':
      return 0.0;
    case 'medium':
      return 0.16;
    case 'high':
      return 0.30;
    case 'hazardous':
      return 0.45;
  }
}

function cloneTiles(tiles: Tile[][]): Tile[][] {
  return tiles.map((row) => row.map((t) => ({ ...t })));
}

function cloneEdges(edges: Record<string, Edge>): Record<string, Edge> {
  const out: Record<string, Edge> = {};
  for (const [k, v] of Object.entries(edges)) {
    out[k] = { ...v, a: { ...v.a }, b: { ...v.b } };
  }
  return out;
}

/**
 * Evolves fire, smoke, gas leaks, electrical sparks, containment lines,
 * ventilation, neighbor exposure, and structural damage at the end of a turn.
 */
export function simulateFireAndSmokeTurn(state: TacticalGameState): {
  state: TacticalGameState;
  events: TurnEvent[];
} {
  const tiles = cloneTiles(state.tiles);
  const edges = cloneEdges(state.edges);
  let rng = state.rngState;
  let structuralIntegrity = state.structuralIntegrity;
  let neighborDamaged = Boolean(state.neighborDamaged);
  const events: TurnEvent[] = [];
  let eventSeq = 0;

  const pushEvent = (
    kind: TurnEvent['kind'],
    pos: GridPos,
    label: string,
    detail: string,
    severity: TurnEvent['severity'],
  ) => {
    eventSeq += 1;
    events.push({
      id: `t${state.turn}_e${eventSeq}`,
      kind,
      pos: { ...pos },
      label,
      detail,
      severity,
    });
  };

  const rand = (): number => {
    const r = nextRand(rng);
    rng = r.nextState;
    return r.value;
  };

  // Snapshot initial fire, smoke & gas state so propagation is simultaneous per turn
  const prevFire: number[][] = state.tiles.map((row) => row.map((t) => t.fire));
  const prevSmoke: number[][] = state.tiles.map((row) => row.map((t) => t.smoke));
  const prevGas: number[][] = state.tiles.map((row) => row.map((t) => t.gas ?? 0));

  // Helper: check if a room has an open/broken exterior window, exterior door, or breached exterior wall
  const isOpenAirType = (rt: Tile['roomType']) =>
    rt === 'exterior' || rt === 'safe_zone' || rt === 'porch' || rt === 'forecourt' || rt === 'vegetation';
  const roomVentilation = new Map<string, boolean>();
  for (const edge of Object.values(edges)) {
    if (!edge.isExterior) continue;
    if (!isEdgeVenting(edge)) continue;
    const ta = tiles[edge.a.y][edge.a.x];
    const tb = tiles[edge.b.y][edge.b.x];
    if (!isOpenAirType(ta.roomType)) {
      roomVentilation.set(ta.roomId, true);
    }
    if (!isOpenAirType(tb.roomType)) {
      roomVentilation.set(tb.roomId, true);
    }
  }

  // Snapshot per-room initial fire and smoke accumulation to evaluate ventilation trade-offs
  const roomInitialFire = new Map<string, number>();
  const roomInitialMaxSmoke = new Map<string, number>();
  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) {
      const t = tiles[y][x];
      if (prevFire[y][x] > 0) {
        roomInitialFire.set(t.roomId, (roomInitialFire.get(t.roomId) ?? 0) + 1);
      }
      roomInitialMaxSmoke.set(t.roomId, Math.max(roomInitialMaxSmoke.get(t.roomId) ?? 0, prevSmoke[y][x]));
    }
  }

  // 1. Ember reignition check (blocked if protected by containment line OR recently cooled!)
  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) {
      const tile = tiles[y][x];
      if (tile.fire === 0 && tile.ember) {
        if ((tile.protectedTurns ?? 0) > 0 || (tile.cooledTurns ?? 0) > 0) {
          tile.ember = false;
          continue;
        }
        const isVented = roomVentilation.get(tile.roomId) ?? false;
        const reigniteChance = 0.28 + combustibleSpreadBonus(tile.combustible) + (isVented ? 0.14 : 0);
        if (rand() < Math.max(0.15, reigniteChance)) {
          tile.fire = 1;
          tile.ember = false;
          tile.smoke = Math.min(3, tile.smoke + 1);
          pushEvent(
            'reignition',
            { x, y },
            'Reignição!',
            `Brasas residuais reacenderam o fogo em (${x + 1},${y + 1}).`,
            'warning',
          );
        }
      }
    }
  }

  // 2. Fire intensification & spread
  const pendingFireIncrease: Array<{ x: number; y: number; level: number; from: GridPos }> = [];
  const wallBrokenRooms = new Set<string>();

  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) {
      const f = prevFire[y][x];
      if (f <= 0) continue;

      const tile = tiles[y][x];
      const isVented = roomVentilation.get(tile.roomId) ?? false;
      const isSuppressed = (tile.protectedTurns ?? 0) > 0 || (tile.cooledTurns ?? 0) > 0;
      const roomWasSmokeHeavy = (roomInitialMaxSmoke.get(tile.roomId) ?? 0) >= 2;

      // Intensify on fuel-rich tiles (suppressed if tile is under wet containment or cooling)
      if (f < 3 && tile.combustible !== 'none' && !isSuppressed) {
        // Venting an enclosed smoke-logged active fire feeds oxygen and can trigger a draft flare-up!
        const draftSurgeBonus = isVented ? (f >= 2 && roomWasSmokeHeavy ? 0.30 : 0.18) : 0;
        const growChance = Math.min(0.92, 0.22 + combustibleSpreadBonus(tile.combustible) + draftSurgeBonus);
        if (rand() < growChance) {
          tiles[y][x].fire = Math.min(3, tiles[y][x].fire + 1);
          if (isVented && f >= 2 && roomWasSmokeHeavy && tiles[y][x].fire >= 3) {
            pushEvent(
              'ventilation_surge',
              { x, y },
              'Alimentação por ventilação!',
              `Entrada de oxigênio intensificou o foco em (${x + 1},${y + 1}) para Nv.${tiles[y][x].fire}!`,
              'critical',
            );
          } else {
            pushEvent(
              'fire_intensify',
              { x, y },
              `Chamas Nv.${tiles[y][x].fire}`,
              `Incêndio ganhou força na área (${x + 1},${y + 1}).`,
              tiles[y][x].fire >= 3 ? 'critical' : 'warning',
            );
          }
        }
      }

      // Hazardous fuel flashover!
      if (tile.hazardFuel && tiles[y][x].fire >= 2) {
        tile.hazardFuel = false;
        tiles[y][x].fire = 3;
        tiles[y][x].rubble = true;
        structuralIntegrity = Math.max(0, structuralIntegrity - 3);
        pushEvent(
          'flashover',
          { x, y },
          'Explosão / Flashover!',
          `Material inflamável explodiu em (${x + 1},${y + 1})! Chamas se alastraram e geraram escombros.`,
          'critical',
        );
        for (const dir of CARDINAL_DIRS) {
          const nx = x + dir.x;
          const ny = y + dir.y;
          if (!inBounds(state, nx, ny)) continue;
          const edge = getEdge(edges, { x, y }, { x: nx, y: ny });
          if (edge?.kind === 'wall' && edge.wallDamage < 2) {
            edge.wallDamage = Math.min(2, edge.wallDamage + 1);
            if (edge.wallDamage >= 2) {
              wallBrokenRooms.add(tile.roomId);
              wallBrokenRooms.add(tiles[ny][nx].roomId);
              pushEvent(
                'structure_damage',
                { x, y },
                'Parede rompeu!',
                `Explosão rompeu a divisória em (${x + 1},${y + 1}), conectando os ambientes.`,
                'critical',
              );
            }
          } else if (edge?.kind === 'door' && (edge.doorState === 'closed' || edge.doorState === 'locked')) {
            edge.doorState = 'breached';
            pushEvent(
              'door_burned',
              { x: nx, y: ny },
              'Porta arrombada pela explosão!',
              `Onda de pressão do flashover rompeu a porta junto a (${nx + 1},${ny + 1}).`,
              'critical',
            );
          }
          const nb = tiles[ny][nx];
          if (
            isEdgeVenting(edge) &&
            nb.roomType !== 'exterior' &&
            nb.roomType !== 'safe_zone' &&
            nb.combustible !== 'none'
          ) {
            pendingFireIncrease.push({ x: nx, y: ny, level: 2, from: { x, y } });
          }
        }
      }

      // Spread to adjacent tiles
      for (const dir of CARDINAL_DIRS) {
        const nx = x + dir.x;
        const ny = y + dir.y;
        if (!inBounds(state, nx, ny)) continue;

        const target = tiles[ny][nx];
        if (target.roomType === 'exterior' || target.roomType === 'safe_zone') continue;

        const edge = getEdge(edges, { x, y }, { x: nx, y: ny });

        // Closed doors retard fire spread, taking damage / burning through first
        if (edge?.kind === 'door' && (edge.doorState === 'closed' || edge.doorState === 'locked')) {
          if (f >= 2 && rand() < 0.35) {
            edge.doorState = 'breached';
            pushEvent(
              'door_burned',
              { x: nx, y: ny },
              'Porta cedeu!',
              `O calor intenso rompeu a porta fechada em (${nx + 1},${ny + 1}), abrindo passagem para fogo e fumaça.`,
              'critical',
            );
          }
          continue;
        }

        // Intact walls block fire spread but take heat damage from intense flames
        if (edge?.kind === 'wall' && edge.wallDamage < 2) {
          if (f >= 3 && !edge.isExterior && rand() < 0.30) {
            edge.wallDamage += 1;
            structuralIntegrity = Math.max(0, structuralIntegrity - 1);
            if (edge.wallDamage >= 2) {
              // Real structural failure: wall opens passage between rooms AND drops debris on the burning tile
              wallBrokenRooms.add(tile.roomId);
              wallBrokenRooms.add(target.roomId);
              if (!tile.rubble && !isOpenAirType(tile.roomType)) {
                tile.rubble = true;
              }
              pushEvent(
                'structure_damage',
                { x, y },
                'Parede rompeu!',
                `Parede interna cedeu ao calor em (${x + 1},${y + 1}), derrubou escombros e abriu passagem entre os cômodos.`,
                'critical',
              );
            } else {
              pushEvent(
                'structure_damage',
                { x, y },
                'Parede rachada',
                `Estrutura interna sofreu fissura pelo calor intenso em (${x + 1},${y + 1}).`,
                'warning',
              );
            }
          }
          continue;
        }

        if (edge?.kind === 'window' && edge.windowState === 'closed') {
          continue;
        }

        // Wet Containment Line or LGE Foam Blanket blocks fire spread across this tile!
        if ((target.protectedTurns ?? 0) > 0 || (target.foamBlanketTurns ?? 0) > 0) {
          pushEvent(
            'containment_hold',
            { x: nx, y: ny },
            (target.foamBlanketTurns ?? 0) > 0 ? 'Manta LGE segurou!' : 'Contenção segurou!',
            (target.foamBlanketTurns ?? 0) > 0
              ? `Manta de espuma LGE bloqueou o avanço das chamas em (${nx + 1},${ny + 1}).`
              : `Linha de proteção impediu o avanço das chamas em (${nx + 1},${ny + 1}).`,
            'info',
          );
          continue;
        }

        // Cooled & stabilized tile resists light flames and heavily reduces spread from stronger fires
        const targetCooled = (target.cooledTurns ?? 0) > 0;
        if (targetCooled && f <= 1) {
          continue;
        }

        // Open passage between tiles: calculate spread probability (including directional wind!)
        if (prevFire[ny][nx] === 0 && target.combustible !== 'none') {
          const base = f === 1 ? 0.14 : f === 2 ? 0.30 : 0.48;
          const targetVented = roomVentilation.get(target.roomId) ?? false;
          const ventDraftBonus = targetVented || (isVented && f >= 2) ? 0.12 : 0;
          const cooledPenalty = targetCooled ? -0.35 : 0;
          // Rural vegetation open-air breeze accelerates wildfire spread across dry brush & exposed farm structures
          const vegetationWindBonus =
            tile.roomType === 'vegetation' &&
            (target.roomType === 'vegetation' || target.roomType === 'barn' || target.roomType === 'rural_house')
              ? 0.12
              : 0;
          const directionalWindBonus =
            isOpenAirType(tile.roomType) || isOpenAirType(target.roomType) || targetVented || isVented
              ? getWindSpreadBonus(state.wind, dir.x, dir.y)
              : getWindSpreadBonus(state.wind, dir.x, dir.y) * 0.4;
          const spreadChance = Math.min(
            0.9,
            Math.max(
              targetCooled ? 0.03 : 0.05,
              base +
                combustibleSpreadBonus(target.combustible) +
                ventDraftBonus +
                cooledPenalty +
                vegetationWindBonus +
                directionalWindBonus,
            ),
          );
          if (rand() < spreadChance) {
            pendingFireIncrease.push({ x: nx, y: ny, level: 1, from: { x, y } });
          }
        }
      }
    }
  }

  // Apply pending fire spreads
  const spreadSeen = new Set<string>();
  for (const spread of pendingFireIncrease) {
    const key = `${spread.x},${spread.y}`;
    if (spreadSeen.has(key)) continue;
    spreadSeen.add(key);
    const tile = tiles[spread.y][spread.x];
    if ((tile.protectedTurns ?? 0) > 0) continue;
    if (tile.fire < spread.level) {
      tile.fire = spread.level;
      tile.ember = false;
      tile.cooledTurns = 0;
      tile.smoke = Math.min(3, Math.max(tile.smoke, 1));
      pushEvent(
        'fire_spread',
        { x: spread.x, y: spread.y },
        'Fogo avançou',
        `As chamas se propagaram para (${spread.x + 1},${spread.y + 1}).`,
        'warning',
      );
    }
  }

  // 2B. Interactive Electrical Sparks (live electrified tiles can spark a new fire!)
  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) {
      const tile = tiles[y][x];
      if (
        tile.electrified &&
        tile.fire === 0 &&
        (tile.protectedTurns ?? 0) <= 0 &&
        (tile.cooledTurns ?? 0) <= 0 &&
        tile.combustible !== 'none'
      ) {
        if (rand() < 0.22) {
          tile.fire = 1;
          tile.smoke = Math.min(3, tile.smoke + 1);
          pushEvent(
            'electrical_spark',
            { x, y },
            'Curto-circuito!',
            `Faísca elétrica iniciou foco em (${x + 1},${y + 1}) — desligue o quadro elétrico!`,
            'critical',
          );
        }
      }
    }
  }

  // 2C. Dynamic Gas & Fuel Leaks, Ventilation & Deterministic Ignition Explosions
  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) {
      const tile = tiles[y][x];
      if (tile.gasValve && !tile.gasValveClosed) {
        tile.gas = 2;
      } else {
        let maxNeighborGas = prevGas[y][x];
        let neighborFuelOrigin = tile.gasSourceKind === 'fuel';
        for (const dir of CARDINAL_DIRS) {
          const nx = x + dir.x;
          const ny = y + dir.y;
          if (!inBounds(state, nx, ny)) continue;
          const edge = getEdge(edges, { x, y }, { x: nx, y: ny });
          if (!isEdgeVenting(edge)) continue;
          if (prevGas[ny][nx] > maxNeighborGas) {
            maxNeighborGas = prevGas[ny][nx];
            if (state.tiles[ny][nx].gasSourceKind === 'fuel') {
              neighborFuelOrigin = true;
            }
          }
        }
        const isVented = roomVentilation.get(tile.roomId) ?? false;
        if (tile.roomType === 'exterior' || tile.roomType === 'safe_zone') {
          tile.gas = 0;
        } else if (isVented && (tile.gas ?? 0) > 0 && tile.gasSourceKind !== 'fuel') {
          tile.gas = Math.max(0, (tile.gas ?? 0) - 1);
        } else if (maxNeighborGas >= 2 && (tile.gas ?? 0) < 1 && rand() < 0.55) {
          tile.gas = 1;
          if (neighborFuelOrigin) {
            tile.gasSourceKind = 'fuel';
          }
          const isFuel = tile.gasSourceKind === 'fuel';
          pushEvent(
            'gas_spread',
            { x, y },
            isFuel ? 'Vazamento de combustível' : 'Vazamento de gás',
            isFuel
              ? `Combustível e vapores inflamáveis escoaram para (${x + 1},${y + 1}).`
              : `Nuvem inflamável de gás avançou para (${x + 1},${y + 1}).`,
            'warning',
          );
        }
      }

      // Deterministic ignition check: Gas/Fuel + Fire or Electrical Spark => Explosion/Flash Ignition!
      if ((tile.gas ?? 0) >= 1 && (tile.fire >= 1 || tile.electrified)) {
        const isFuel = tile.gasSourceKind === 'fuel';
        tile.gas = 0;
        tile.fire = 3;
        tile.smoke = 3;
        tile.rubble = true;
        tile.cooledTurns = 0;
        structuralIntegrity = Math.max(0, structuralIntegrity - 3);
        pushEvent(
          'gas_explosion',
          { x, y },
          isFuel ? 'IGNIÇÃO DE COMBUSTÍVEL!' : 'EXPLOSÃO DE GÁS!',
          isFuel
            ? `Vazamento de combustível entrou em ignição em (${x + 1},${y + 1}), propagando chamas intensas!`
            : `Bolsa de gás inflamou em (${x + 1},${y + 1}), causando danos graves à estrutura!`,
          'critical',
        );
        for (const dir of CARDINAL_DIRS) {
          const nx = x + dir.x;
          const ny = y + dir.y;
          if (!inBounds(state, nx, ny)) continue;
          const edge = getEdge(edges, { x, y }, { x: nx, y: ny });
          if (edge?.kind === 'wall' && !edge.isExterior && edge.wallDamage < 2) {
            edge.wallDamage = Math.min(2, edge.wallDamage + 1);
            if (edge.wallDamage >= 2) {
              wallBrokenRooms.add(tile.roomId);
              wallBrokenRooms.add(tiles[ny][nx].roomId);
              pushEvent(
                'structure_damage',
                { x, y },
                'Parede rompeu!',
                `Explosão de gás rompeu a parede divisória em (${x + 1},${y + 1}).`,
                'critical',
              );
            }
          } else if (edge?.kind === 'door' && (edge.doorState === 'closed' || edge.doorState === 'locked')) {
            edge.doorState = 'breached';
            pushEvent(
              'door_burned',
              { x: nx, y: ny },
              'Porta rompida pela explosão!',
              `Explosão de gás arrombou a porta adjacente em (${nx + 1},${ny + 1}).`,
              'critical',
            );
          }
          const nb = tiles[ny][nx];
          if (
            isEdgeVenting(edge) &&
            nb.roomType !== 'exterior' &&
            nb.roomType !== 'safe_zone' &&
            nb.combustible !== 'none' &&
            (nb.protectedTurns ?? 0) <= 0
          ) {
            nb.fire = Math.max(nb.fire, 2);
            nb.gas = 0;
            nb.cooledTurns = 0;
          }
        }
      }
    }
  }

  // 3. Structural damage from roaring fires + Neighboring property exposure check
  let fireStructuralHits = 0;
  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) {
      const tile = tiles[y][x];
      if (tile.neighborRisk && tile.fire >= 2 && !neighborDamaged) {
        neighborDamaged = true;
        pushEvent(
          'neighbor_spread',
          { x, y },
          'Imóvel vizinho atingido!',
          `O calor atravessou a parede de divisa em (${x + 1},${y + 1})!`,
          'critical',
        );
      }

      if (tile.fire >= 3) {
        tile.structuralDamage = Math.min(3, tile.structuralDamage + 1);
        fireStructuralHits += 1;
        if (tile.structuralDamage >= 3 && !tile.rubble && !isOpenAirType(tile.roomType) && rand() < 0.35) {
          tile.rubble = true;
          pushEvent(
            'rubble_fall',
            { x, y },
            'Desabamento local',
            `Teto/alvenaria cedeu em (${x + 1},${y + 1}), bloqueando passagem com escombros.`,
            'critical',
          );
        }
      } else if (tile.fire === 2 && rand() < 0.22) {
        tile.structuralDamage = Math.min(2, tile.structuralDamage + 1);
        fireStructuralHits += 1;
      }
    }
  }
  if (fireStructuralHits > 0) {
    const delta = Math.min(3, Math.ceil(fireStructuralHits / 2));
    structuralIntegrity = Math.max(0, structuralIntegrity - delta);
  }

  // Recompute which rooms still have active flames AFTER spread/ignition, and allow newly broken walls to share ventilation
  const roomActiveFireNow = new Map<string, number>();
  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) {
      const t = tiles[y][x];
      if (t.fire > 0) {
        roomActiveFireNow.set(t.roomId, (roomActiveFireNow.get(t.roomId) ?? 0) + 1);
      }
    }
  }
  if (wallBrokenRooms.size > 0) {
    // Re-check exterior ventilation and propagate ventilation across ruptured interior walls
    for (const edge of Object.values(edges)) {
      if (!edge.isExterior || !isEdgeVenting(edge)) continue;
      const ta = tiles[edge.a.y][edge.a.x];
      const tb = tiles[edge.b.y][edge.b.x];
      if (!isOpenAirType(ta.roomType)) roomVentilation.set(ta.roomId, true);
      if (!isOpenAirType(tb.roomType)) roomVentilation.set(tb.roomId, true);
    }
    let propagated = true;
    while (propagated) {
      propagated = false;
      for (const edge of Object.values(edges)) {
        if (edge.isExterior || edge.kind !== 'wall' || edge.wallDamage < 2) continue;
        const ra = tiles[edge.a.y][edge.a.x].roomId;
        const rb = tiles[edge.b.y][edge.b.x].roomId;
        if (!wallBrokenRooms.has(ra) && !wallBrokenRooms.has(rb)) continue;
        const va = roomVentilation.get(ra) ?? false;
        const vb = roomVentilation.get(rb) ?? false;
        if (va && !vb) {
          roomVentilation.set(rb, true);
          propagated = true;
        } else if (vb && !va) {
          roomVentilation.set(ra, true);
          propagated = true;
        }
      }
    }
  }

  // 4. Dynamic Smoke Generation, Accumulation, Cross-Room Migration & Ventilation
  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) {
      const tile = tiles[y][x];
      if (tile.roomType === 'exterior' || tile.roomType === 'safe_zone' || tile.roomType === 'porch') {
        tile.smoke = Math.max(0, tile.smoke - 1);
        if ((tile.protectedTurns ?? 0) > 0) {
          tile.protectedTurns = Math.max(0, (tile.protectedTurns ?? 0) - 1);
        }
        if ((tile.cooledTurns ?? 0) > 0) {
          tile.cooledTurns = Math.max(0, (tile.cooledTurns ?? 0) - 1);
        }
        continue;
      }

      if (tile.roomType === 'vegetation' || tile.roomType === 'forecourt') {
        if (tile.fire >= 2) {
          tile.smoke = Math.min(3, Math.max(tile.smoke, 2));
        } else if (tile.fire === 1) {
          tile.smoke = Math.min(2, Math.max(tile.smoke, 1));
        } else {
          tile.smoke = Math.max(0, tile.smoke - 1);
        }
        if ((tile.protectedTurns ?? 0) > 0) {
          tile.protectedTurns = Math.max(0, (tile.protectedTurns ?? 0) - 1);
        }
        if ((tile.cooledTurns ?? 0) > 0) {
          tile.cooledTurns = Math.max(0, (tile.cooledTurns ?? 0) - 1);
        }
        continue;
      }

      if (tile.fire >= 2) {
        tile.smoke = Math.min(3, Math.max(tile.smoke, 2) + (tile.fire >= 3 ? 1 : 0));
      } else if (tile.fire === 1) {
        tile.smoke = Math.min(3, Math.max(tile.smoke, 1));
      }

      let maxNeighborSmoke = prevSmoke[y][x];
      let hasActiveFireNeighbor = false;
      for (const dir of CARDINAL_DIRS) {
        const nx = x + dir.x;
        const ny = y + dir.y;
        if (!inBounds(state, nx, ny)) continue;
        const edge = getEdge(edges, { x, y }, { x: nx, y: ny });
        if (!isEdgeVenting(edge)) continue;
        const neighborSmokeNow = Math.max(prevSmoke[ny][nx], tiles[ny][nx].fire >= 2 ? 2 : tiles[ny][nx].fire === 1 ? 1 : 0);
        if (neighborSmokeNow > maxNeighborSmoke) {
          maxNeighborSmoke = neighborSmokeNow;
        }
        if (tiles[ny][nx].fire >= 1) {
          hasActiveFireNeighbor = true;
        }
      }

      const isVented = roomVentilation.get(tile.roomId) ?? false;
      const roomStillHasFire = (roomActiveFireNow.get(tile.roomId) ?? 0) > 0;

      // Smoke migration across open doors, windows, and broken walls
      if (maxNeighborSmoke >= 2 && tile.smoke < maxNeighborSmoke - 1) {
        tile.smoke = Math.min(3, tile.smoke + 1);
      } else if (!isVented && maxNeighborSmoke >= 3 && tile.smoke < 2) {
        tile.smoke = Math.min(3, tile.smoke + 1);
      } else if (hasActiveFireNeighbor && tile.smoke < 2 && rand() < 0.65) {
        tile.smoke = Math.min(3, tile.smoke + 1);
      }

      // Enclosed unvented rooms trap and build smoke aggressively when fire is present
      if (!isVented && (tile.fire >= 1 || hasActiveFireNeighbor || roomStillHasFire) && tile.smoke < 3 && rand() < 0.42) {
        tile.smoke = Math.min(3, tile.smoke + 1);
      }

      // Ventilation clears smoke reliably in fire-free rooms when not fed by a denser adjacent plume
      if (isVented && tile.fire === 0 && tile.smoke > 0) {
        const shouldClear =
          !roomStillHasFire && !hasActiveFireNeighbor && tile.smoke >= maxNeighborSmoke
            ? true
            : rand() < 0.55;
        if (shouldClear) {
          tile.smoke = Math.max(0, tile.smoke - 1);
          pushEvent(
            'smoke_vent',
            { x, y },
            'Ventilação',
            `Fumaça dissipou pela abertura externa em (${x + 1},${y + 1}).`,
            'info',
          );
        }
      }

      // Decrement wet containment, cooling & LGE foam blanket turns after defending this turn
      if ((tile.protectedTurns ?? 0) > 0) {
        tile.protectedTurns = Math.max(0, (tile.protectedTurns ?? 0) - 1);
      }
      if ((tile.cooledTurns ?? 0) > 0) {
        tile.cooledTurns = Math.max(0, (tile.cooledTurns ?? 0) - 1);
      }
      if ((tile.foamBlanketTurns ?? 0) > 0) {
        tile.foamBlanketTurns = Math.max(0, (tile.foamBlanketTurns ?? 0) - 1);
      }
    }
  }

  const windStep = advanceWindForTurn(state.wind, rand(), state.turn);

  return {
    state: {
      ...state,
      rngState: rng,
      tiles,
      edges,
      wind: windStep.wind,
      structuralIntegrity,
      neighborDamaged,
    },
    events,
  };
}
