import { getSelectedFirefighter, getValidTargetsForMode, hasEquipment } from './actions';
import { getVictimMobilityMode } from './humanFactors';
import { computeReachableTiles, getEdge, inBounds, isResupplyTile, isSafeZoneTile, manhattan, posEqual } from './map';
import { classifyTileFire } from './tacticalDepth';
import { ActionMode, GridPos, TacticalGameState } from './types';
import { canHydrantSupplyTruck, getFirefighterHoseLine, getHydrantAt, isTruckAnchorTile } from './water';

export type SmartClickAction =
  | { kind: 'select_firefighter'; firefighterId: string; reasonLabel: string }
  | { kind: 'mode_action'; mode: ActionMode; pos: GridPos; reasonLabel: string }
  | { kind: 'resupply'; reasonLabel: string }
  | { kind: 'refill_truck'; reasonLabel: string }
  | { kind: 'inspect_tile'; pos: GridPos; reasonLabel: string };

function isTargetInList(list: GridPos[], pos: GridPos): boolean {
  return list.some((p) => posEqual(p, pos));
}

/**
 * Deterministic Smart Click resolver for when the player clicks a map tile while in default 'move' mode.
 * Infers the single highest-value legal tactical action on `pos` respecting AP, range, tools, and rules.
 * Never overrides explicit player-selected modes (hose, breach, door, etc.) — caller invokes this only in 'move' mode.
 */
export function resolveSmartClickAction(
  state: TacticalGameState,
  pos: GridPos,
): SmartClickAction {
  const ff = getSelectedFirefighter(state);
  if (!ff || !inBounds(state, pos.x, pos.y)) {
    return { kind: 'inspect_tile', pos, reasonLabel: 'Setor inspecionado.' };
  }

  // 1. Clicking another operational firefighter selects them directly
  const clickedFf = state.firefighters.find(
    (f) => posEqual(f.pos, pos) && f.id !== ff.id && f.status !== 'incapacitated',
  );
  if (clickedFf) {
    return {
      kind: 'select_firefighter',
      firefighterId: clickedFf.id,
      reasonLabel: `Smart Click: Selecionado ${clickedFf.name}`,
    };
  }

  // Incapacitated colleague adjacent -> APH first aid!
  const clickedDownFf = state.firefighters.find(
    (f) => posEqual(f.pos, pos) && f.id !== ff.id && f.status === 'incapacitated',
  );
  if (clickedDownFf && ff.ap >= 1) {
    const aidTargets = getValidTargetsForMode(state, ff, 'first_aid');
    if (isTargetInList(aidTargets, pos)) {
      return {
        kind: 'mode_action',
        mode: 'first_aid',
        pos,
        reasonLabel: `Smart Click: Prestar APH a ${clickedDownFf.name}`,
      };
    }
  }

  const tile = state.tiles[pos.y][pos.x];
  const canAct = ff.status !== 'incapacitated' && ff.ap >= 1;

  // 2. Clicking own tile
  if (posEqual(ff.pos, pos)) {
    if (canAct) {
      // Drop/deliver victim on safe zone
      if ((ff.carryingId || ff.escortingVictimId) && isSafeZoneTile(state, pos)) {
        return {
          kind: 'mode_action',
          mode: 'carry',
          pos,
          reasonLabel: 'Smart Click: Concluir entrega na Zona Segura',
        };
      }
      // Standing on fire/ember -> extinguish own tile if possible
      if (tile.fire > 0 || tile.ember) {
        const extTargets = getValidTargetsForMode(state, ff, 'extinguisher');
        if (isTargetInList(extTargets, pos)) {
          return {
            kind: 'mode_action',
            mode: 'extinguisher',
            pos,
            reasonLabel: 'Smart Click: Combater foco local com Extintor',
          };
        }
      }
      // Standing on ABT resupply tile & needs air/heat/extinguisher/thermal refill
      const ext = ff.equipment.find((e) => e.kind === 'extinguisher');
      const thermal = ff.equipment.find((e) => e.kind === 'thermal_camera');
      const needsResupply =
        ff.air < 90 ||
        ff.heat >= 25 ||
        ff.exhaustion >= 30 ||
        (ext && ext.maxCharges !== undefined && (ext.charges ?? 0) < ext.maxCharges) ||
        (thermal && thermal.maxCharges !== undefined && (thermal.charges ?? 0) < thermal.maxCharges);
      if (needsResupply && isResupplyTile(state, pos)) {
        return {
          kind: 'resupply',
          reasonLabel: 'Smart Click: Reabastecer EPR e equipamentos na ABT',
        };
      }
    }
    return {
      kind: 'inspect_tile',
      pos,
      reasonLabel: 'Setor atual inspecionado.',
    };
  }

  // 3. Revealed victim on clicked tile (adjacent/in-range -> breach trapped, APH, or carry/escort)
  const clickedVictim = state.pois.find(
    (p) =>
      p.kind === 'victim' &&
      p.revealed &&
      !p.rescued &&
      !p.lost &&
      !p.carriedBy &&
      posEqual(p.pos, pos),
  );
  if (clickedVictim) {
    if (canAct) {
      const mobility = getVictimMobilityMode(clickedVictim);
      if (mobility === 'trapped') {
        const breachTargets = getValidTargetsForMode(state, ff, 'breach');
        if (isTargetInList(breachTargets, pos)) {
          return {
            kind: 'mode_action',
            mode: 'breach',
            pos,
            reasonLabel: `Smart Click: Desencarcerar ${clickedVictim.name}`,
          };
        }
      }
      const needsAph =
        !clickedVictim.triageEvaluated ||
        !clickedVictim.stabilized ||
        Boolean(clickedVictim.bleeding);
      if (needsAph) {
        const aidTargets = getValidTargetsForMode(state, ff, 'first_aid');
        if (isTargetInList(aidTargets, pos)) {
          return {
            kind: 'mode_action',
            mode: 'first_aid',
            pos,
            reasonLabel: `Smart Click: Triagem e APH em ${clickedVictim.name}`,
          };
        }
      }
      if (!ff.carryingId && !ff.escortingVictimId) {
        const carryTargets = getValidTargetsForMode(state, ff, 'carry');
        if (isTargetInList(carryTargets, pos)) {
          return {
            kind: 'mode_action',
            mode: 'carry',
            pos,
            reasonLabel:
              mobility === 'must_carry'
                ? `Smart Click: Carregar ${clickedVictim.name}`
                : `Smart Click: Conduzir ${clickedVictim.name} até a Zona Segura`,
          };
        }
      }
    }
    return {
      kind: 'inspect_tile',
      pos,
      reasonLabel: `Vítima selecionada: ${clickedVictim.name}. Aproxime-se para atender ou evacuar.`,
    };
  }

  // 4. Unrevealed POI (?) adjacent -> Inspect
  const unrevealedPoi = state.pois.find(
    (p) => !p.revealed && !p.rescued && !p.lost && posEqual(p.pos, pos),
  );
  if (unrevealedPoi && canAct) {
    const inspectTargets = getValidTargetsForMode(state, ff, 'inspect');
    if (isTargetInList(inspectTargets, pos)) {
      return {
        kind: 'mode_action',
        mode: 'inspect',
        pos,
        reasonLabel: 'Smart Click: Investigar ponto suspeito (?)',
      };
    }
  }

  // 5. Isolable environmental hazard (electrical panel, gas valve, hazard fuel) in range -> Isolate
  const hasIsolableHazard =
    (tile.electricalPanel && !tile.electricalShutoff) ||
    (tile.gasValve && !tile.gasValveClosed) ||
    (tile.hazardFuel && tile.fire === 0);
  if (hasIsolableHazard && canAct) {
    const isoTargets = getValidTargetsForMode(state, ff, 'isolate');
    if (isTargetInList(isoTargets, pos)) {
      return {
        kind: 'mode_action',
        mode: 'isolate',
        pos,
        reasonLabel: tile.electricalPanel
          ? 'Smart Click: Desligar quadro elétrico'
          : tile.gasValve
            ? 'Smart Click: Fechar registro de gás/combustível'
            : 'Smart Click: Isolar material inflamável',
      };
    }
  }

  // 6. Hydrant or ABT truck -> Connect hose line / hydrant or refill truck
  const clickedHydrant = getHydrantAt(state, pos);
  if (clickedHydrant && clickedHydrant.operational) {
    if (canAct) {
      if (!clickedHydrant.connected) {
        const hoseLineTargets = getValidTargetsForMode(state, ff, 'hose_line');
        if (isTargetInList(hoseLineTargets, pos)) {
          return {
            kind: 'mode_action',
            mode: 'hose_line',
            pos,
            reasonLabel: `Smart Click: Conectar ${clickedHydrant.name}`,
          };
        }
      } else if (
        manhattan(ff.pos, pos) <= 1 &&
        canHydrantSupplyTruck(state, clickedHydrant) &&
        (!clickedHydrant.supplyingTruck ||
          state.waterSystem.truckWaterLiters < state.waterSystem.truckMaxWaterLiters)
      ) {
        return {
          kind: 'refill_truck',
          reasonLabel: `Smart Click: Abastecer ABT-04 via ${clickedHydrant.name}`,
        };
      } else if (hasEquipment(ff, 'hose')) {
        const activeLine = getFirefighterHoseLine(state, ff.id);
        const hoseLineTargets = getValidTargetsForMode(state, ff, 'hose_line');
        if (
          isTargetInList(hoseLineTargets, pos) &&
          (!activeLine || activeLine.status !== 'connected' || activeLine.sourceId !== clickedHydrant.id)
        ) {
          return {
            kind: 'mode_action',
            mode: 'hose_line',
            pos,
            reasonLabel: `Smart Click: Acoplar mangueira em ${clickedHydrant.name}`,
          };
        }
      }
    }
    const reachable = computeReachableTiles(state, ff);
    if (!canAct || !reachable.has(`${pos.x},${pos.y}`)) {
      return {
        kind: 'inspect_tile',
        pos,
        reasonLabel: `${clickedHydrant.name} inspecionado.`,
      };
    }
  }

  if (isTruckAnchorTile(state, pos) && posEqual(pos, state.waterSystem.truckPos)) {
    if (canAct && hasEquipment(ff, 'hose')) {
      const activeLine = getFirefighterHoseLine(state, ff.id);
      const hoseLineTargets = getValidTargetsForMode(state, ff, 'hose_line');
      if (isTargetInList(hoseLineTargets, pos) && (!activeLine || activeLine.status !== 'connected')) {
        return {
          kind: 'mode_action',
          mode: 'hose_line',
          pos,
          reasonLabel: 'Smart Click: Conectar mangueira na Viatura ABT-04',
        };
      }
    }
    return {
      kind: 'inspect_tile',
      pos,
      reasonLabel: 'Viatura ABT-04 inspecionada.',
    };
  }

  // 7. Active Fire or Ember on tile (perceived) -> Foam (Class B), Hose, or Extinguisher
  if (canAct && (tile.fire > 0 || tile.ember) && (tile.visible || tile.explored || tile.thermalRevealed)) {
    const fireClass = classifyTileFire(tile);
    const hoseTargets = getValidTargetsForMode(state, ff, 'hose');
    const foamTargets = getValidTargetsForMode(state, ff, 'foam');
    const extTargets = getValidTargetsForMode(state, ff, 'extinguisher');

    if (fireClass === 'B' && isTargetInList(foamTargets, pos)) {
      return {
        kind: 'mode_action',
        mode: 'foam',
        pos,
        reasonLabel: 'Smart Click: Aplicar Espuma LGE em foco Classe B',
      };
    }
    if (isTargetInList(hoseTargets, pos)) {
      return {
        kind: 'mode_action',
        mode: 'hose',
        pos,
        reasonLabel: tile.fire > 0 ? 'Smart Click: Combater foco com Mangueira' : 'Smart Click: Rescaldo de brasa com Mangueira',
      };
    }
    if (isTargetInList(extTargets, pos)) {
      return {
        kind: 'mode_action',
        mode: 'extinguisher',
        pos,
        reasonLabel: 'Smart Click: Combater foco com Extintor',
      };
    }
    if (isTargetInList(foamTargets, pos)) {
      return {
        kind: 'mode_action',
        mode: 'foam',
        pos,
        reasonLabel: 'Smart Click: Aplicar Espuma LGE no foco',
      };
    }
    // Never accidentally walk directly into active flames on Smart Click!
    if (tile.fire > 0) {
      return {
        kind: 'inspect_tile',
        pos,
        reasonLabel: hasEquipment(ff, 'hose')
          ? 'Foco fora do alcance ou linha sem água — conecte a mangueira [H] antes de atacar.'
          : 'Foco ativo: aproxime um combatente com mangueira ou extintor para atacar.',
      };
    }
  }

  // 8. Adjacent structural barrier: closed door/window -> door, locked door/rubble -> breach, ladder -> ladder
  if (canAct && manhattan(ff.pos, pos) === 1) {
    const edge = getEdge(state.edges, ff.pos, pos);
    if (
      edge &&
      ((edge.kind === 'door' && edge.doorState === 'closed') ||
        (edge.kind === 'window' && edge.windowState === 'closed'))
    ) {
      const doorTargets = getValidTargetsForMode(state, ff, 'door');
      if (isTargetInList(doorTargets, pos)) {
        return {
          kind: 'mode_action',
          mode: 'door',
          pos,
          reasonLabel: edge.kind === 'window' ? 'Smart Click: Abrir janela' : 'Smart Click: Abrir porta',
        };
      }
    }

    if (
      tile.rubble ||
      (edge && edge.kind === 'door' && edge.doorState === 'locked')
    ) {
      const breachTargets = getValidTargetsForMode(state, ff, 'breach');
      if (isTargetInList(breachTargets, pos)) {
        return {
          kind: 'mode_action',
          mode: 'breach',
          pos,
          reasonLabel: tile.rubble ? 'Smart Click: Remover escombros' : 'Smart Click: Arrombar porta trancada',
        };
      }
    }
  }

  if (canAct) {
    const ladderTargets = getValidTargetsForMode(state, ff, 'ladder');
    if (isTargetInList(ladderTargets, pos) && (tile.isLadderAccess || manhattan(ff.pos, pos) === 1)) {
      const edge = manhattan(ff.pos, pos) === 1 ? getEdge(state.edges, ff.pos, pos) : undefined;
      if (tile.isLadderAccess || (edge?.kind === 'window' && edge.isExterior)) {
        return {
          kind: 'mode_action',
          mode: 'ladder',
          pos,
          reasonLabel: 'Smart Click: Utilizar escada de acesso',
        };
      }
    }
  }

  // 9. Standard Move if tile is reachable
  if (canAct) {
    const reachable = computeReachableTiles(state, ff);
    if (reachable.has(`${pos.x},${pos.y}`)) {
      return {
        kind: 'mode_action',
        mode: 'move',
        pos,
        reasonLabel: 'Deslocamento executado.',
      };
    }
  }

  // 10. Non-reachable or 0 PA -> inspect tile gracefully
  return {
    kind: 'inspect_tile',
    pos,
    reasonLabel: 'Setor inspecionado (fora do alcance de ação imediata).',
  };
}
