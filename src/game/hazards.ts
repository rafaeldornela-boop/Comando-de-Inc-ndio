import { CARDINAL_DIRS, getEdge, inBounds, isEdgeVenting, isSafeZoneTile } from './map';
import { Firefighter, PointOfInterest, TacticalGameState, TurnEvent } from './types';

/**
 * Applies environmental hazards (smoke inhalation, EPR air consumption, gas toxicity,
 * electrical shock, heat exposure, injury/incapacitation, and victim condition deterioration) at turn end.
 */
export function simulateHazardsTurn(state: TacticalGameState): {
  state: TacticalGameState;
  events: TurnEvent[];
} {
  const events: TurnEvent[] = [];
  let seq = 0;

  const pois: PointOfInterest[] = state.pois.map((p) => ({ ...p, pos: { ...p.pos } }));
  const firefighters: Firefighter[] = state.firefighters.map((ff) => ({
    ...ff,
    pos: { ...ff.pos },
    perks: ff.perks ? [...ff.perks] : [],
    equipment: ff.equipment.map((eq) => ({ ...eq })),
  }));

  for (const ff of firefighters) {
    const tile = state.tiles[ff.pos.y][ff.pos.x];
    const inSafe = isSafeZoneTile(state, ff.pos) || tile.roomType === 'exterior';

    // Check adjacent fire heat radiation
    let adjacentMaxFire = 0;
    for (const dir of CARDINAL_DIRS) {
      const nx = ff.pos.x + dir.x;
      const ny = ff.pos.y + dir.y;
      if (!inBounds(state, nx, ny)) continue;
      const edge = getEdge(state.edges, ff.pos, { x: nx, y: ny });
      if (!isEdgeVenting(edge)) continue;
      adjacentMaxFire = Math.max(adjacentMaxFire, state.tiles[ny][nx].fire);
    }

    // EPR protection check
    const scba = ff.equipment.find((e) => e.kind === 'scba');
    const scbaActive = Boolean(scba && scba.active !== false && ff.air > 0);
    const hasIronLungs = Boolean(ff.perks?.includes('iron_lungs'));
    const hasRiskSense = Boolean(ff.perks?.includes('risk_sense'));
    const isHazmat = ff.specialty === 'hazmat';
    const hasHazShield = Boolean(ff.perks?.includes('haz_suit_shield'));

    // 1. Smoke & Gas exposure
    const toxicLevel = Math.max(tile.smoke, tile.gas ?? 0);
    const inGasZone = (tile.gas ?? 0) > 0 || Boolean(tile.hazardFuel);
    if (toxicLevel > 0) {
      if (scbaActive) {
        const rawBurn = toxicLevel === 1 ? 8 : toxicLevel === 2 ? 16 : 24;
        let airMult = 1;
        if (hasIronLungs) airMult *= 0.65;
        if (hasHazShield && inGasZone) airMult *= 0.7;
        const airBurn = Math.max(4, Math.round(rawBurn * airMult));
        ff.air = Math.max(0, ff.air - airBurn);
        if (ff.air === 0) {
          seq += 1;
          events.push({
            id: `h${state.turn}_${seq}`,
            kind: 'firefighter_hazard',
            pos: { ...ff.pos },
            label: `${ff.callsign}: Ar esgotado!`,
            detail: `${ff.name} zerou a reserva de ar do EPR e sofre exposição à fumaça.`,
            severity: 'critical',
          });
        }
      } else {
        const rawDmg = toxicLevel === 1 ? 8 : toxicLevel === 2 ? 16 : 26;
        const dmgMult = hasHazShield ? 0.4 : isHazmat && (tile.gas ?? 0) >= tile.smoke ? 0.6 : 1;
        const smokeDmg = Math.max(2, Math.round(rawDmg * dmgMult));
        ff.health = Math.max(0, ff.health - smokeDmg);
        ff.exhaustion = Math.min(100, ff.exhaustion + smokeDmg);
        seq += 1;
        events.push({
          id: `h${state.turn}_${seq}`,
          kind: 'firefighter_hazard',
          pos: { ...ff.pos },
          label: `${ff.callsign} -${smokeDmg} HP`,
          detail:
            (tile.gas ?? 0) > tile.smoke
              ? `${ff.name} inalou gás vazado sem EPR ativo.`
              : `${ff.name} inalou fumaça sem proteção respiratória ativa.`,
          severity: 'warning',
        });
      }
    }

    // 1B. Live Electrified Floor Hazard
    if (tile.electrified && !hasRiskSense && !isHazmat && !hasHazShield) {
      const shockDmg = 14;
      ff.health = Math.max(0, ff.health - shockDmg);
      seq += 1;
      events.push({
        id: `h${state.turn}_${seq}`,
        kind: 'electrical_shock',
        pos: { ...ff.pos },
        label: `${ff.callsign}: Choque!`,
        detail: `${ff.name} sofreu descarga elétrica em piso energizado (-${shockDmg} HP). Desligue o quadro elétrico!`,
        severity: 'critical',
      });
    }

    // 2. Heat & direct fire exposure
    if (tile.fire >= 1) {
      const heatAdd = tile.fire === 1 ? 22 : tile.fire === 2 ? 38 : 55;
      const burnDmg = tile.fire === 1 ? 14 : tile.fire === 2 ? 26 : 42;
      ff.heat = Math.min(100, ff.heat + heatAdd);
      ff.health = Math.max(0, ff.health - burnDmg);
      seq += 1;
      events.push({
        id: `h${state.turn}_${seq}`,
        kind: 'firefighter_hazard',
        pos: { ...ff.pos },
        label: `${ff.callsign}: Queimadura!`,
        detail: `${ff.name} permaneceu sobre chamas e sofreu ${burnDmg} de dano térmico.`,
        severity: 'critical',
      });
    } else if (adjacentMaxFire >= 2) {
      ff.heat = Math.min(100, ff.heat + (adjacentMaxFire === 3 ? 24 : 12));
      if (ff.heat >= 75) {
        ff.health = Math.max(0, ff.health - 10);
        seq += 1;
        events.push({
          id: `h${state.turn}_${seq}`,
          kind: 'firefighter_hazard',
          pos: { ...ff.pos },
          label: `${ff.callsign}: Calor extremo`,
          detail: `${ff.name} atingiu sobrecarga térmica próxima ao incêndio.`,
          severity: 'warning',
        });
      }
    } else if (inSafe) {
      ff.heat = Math.max(0, ff.heat - 25);
      ff.exhaustion = Math.max(0, ff.exhaustion - 20);
    } else {
      ff.heat = Math.max(0, ff.heat - 8);
    }

    // Exhaustion from carrying heavy load (aph_rapid_evac eliminates carry fatigue)
    if (ff.carryingId) {
      const fatigue = ff.perks?.includes('aph_rapid_evac')
        ? 0
        : ff.archetype === 'Novato Vigoroso'
          ? 5
          : 10;
      ff.exhaustion = Math.min(100, ff.exhaustion + fatigue);
    }

    const baseHealthyAp = ff.perks?.includes('tactical_ap') ? 5 : 4;

    // 3. Update Firefighter Status & Reset AP for next turn
    if (ff.health <= 0) {
      const wasOperational = ff.status !== 'incapacitated';
      ff.status = 'incapacitated';
      ff.ap = 0;
      ff.maxAp = 0;
      if (ff.carryingId && ff.carryingKind === 'victim') {
        const carriedPoi = pois.find((p) => p.id === ff.carryingId);
        if (carriedPoi) {
          carriedPoi.carriedBy = null;
          carriedPoi.pos = { ...ff.pos };
        }
        ff.carryingId = null;
        ff.carryingKind = null;
      }
      if (wasOperational) {
        seq += 1;
        events.push({
          id: `h${state.turn}_${seq}`,
          kind: 'firefighter_down',
          pos: { ...ff.pos },
          label: `${ff.callsign} INCAPACITADO!`,
          detail: `${ff.name} perdeu consciência e precisa ser socorrido por um colega!`,
          severity: 'critical',
        });
      }
    } else if (ff.health <= 45 || ff.exhaustion >= 80) {
      ff.status = 'injured';
      ff.maxAp = Math.max(3, baseHealthyAp - 1);
      ff.ap = ff.maxAp;
    } else {
      ff.status = 'operational';
      ff.maxAp = baseHealthyAp;
      ff.ap = baseHealthyAp;
    }

    ff.usedSupportThisTurn = false;
    ff.usedHazBonusThisTurn = false;
  }

  const teamHasIntensiveStabilize = firefighters.some(
    (f) => f.status !== 'incapacitated' && f.perks?.includes('aph_field_stabilize'),
  );

  // 4. Victim environmental deterioration
  for (const poi of pois) {
    if (poi.kind !== 'victim' || poi.rescued || poi.lost) continue;

    if (poi.carriedBy) {
      const carrier = firefighters.find((f) => f.id === poi.carriedBy);
      if (carrier) {
        poi.pos = { ...carrier.pos };
      }
    }

    const tile = state.tiles[poi.pos.y][poi.pos.x];
    let dmg = 0;
    if (tile.fire >= 2) {
      dmg += tile.fire === 3 ? 45 : 28;
    } else if (tile.fire === 1) {
      dmg += 16;
    }

    if (tile.smoke >= 2) {
      dmg += tile.smoke === 3 ? 14 : 8;
    } else if (tile.smoke === 1 && !poi.stabilized) {
      dmg += 3;
    }

    if ((tile.gas ?? 0) >= 2) {
      dmg += 10;
    }

    if (poi.stabilized) {
      dmg = Math.floor(dmg * (teamHasIntensiveStabilize ? 0.3 : 0.45));
    }

    if (dmg > 0) {
      poi.health = Math.max(0, poi.health - dmg);
      if (poi.health <= 0) {
        poi.lost = true;
        if (poi.carriedBy) {
          const carrier = firefighters.find((f) => f.id === poi.carriedBy);
          if (carrier) {
            carrier.carryingId = null;
            carrier.carryingKind = null;
          }
          poi.carriedBy = null;
        }
        seq += 1;
        events.push({
          id: `v${state.turn}_${seq}`,
          kind: 'victim_lost',
          pos: { ...poi.pos },
          label: 'Vítima perdida!',
          detail: `${poi.name} não resistiu às condições críticas do incêndio.`,
          severity: 'critical',
        });
      } else if (poi.revealed || poi.thermalIdentified) {
        seq += 1;
        events.push({
          id: `v${state.turn}_${seq}`,
          kind: 'victim_hazard',
          pos: { ...poi.pos },
          label: `${poi.name}: Risco`,
          detail: `${poi.name} sofreu desgaste por fumaça/calor (${poi.health}% vitalidade).`,
          severity: poi.health <= 35 ? 'critical' : 'warning',
        });
      }
    }
  }

  return {
    state: {
      ...state,
      firefighters,
      pois,
    },
    events,
  };
}
