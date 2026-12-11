import { hasClearLine, manhattan } from './map';
import { evaluateReconnaissance } from './operations';
import { TacticalGameState } from './types';

/**
 * Recomputes dynamic visibility, progressive room exploration,
 * and triggers incomplete-information field discoveries when new sectors are revealed.
 */
export function recomputeVisibility(state: TacticalGameState): TacticalGameState {
  const tiles = state.tiles.map((row) =>
    row.map((tile) => ({
      ...tile,
      visible:
        tile.roomType === 'exterior' ||
        tile.roomType === 'safe_zone' ||
        tile.roomType === 'porch' ||
        tile.roomType === 'loading_bay' ||
        tile.roomType === 'forecourt' ||
        tile.roomType === 'vegetation',
      explored:
        tile.explored ||
        tile.roomType === 'exterior' ||
        tile.roomType === 'safe_zone' ||
        tile.roomType === 'porch' ||
        tile.roomType === 'loading_bay' ||
        tile.roomType === 'forecourt' ||
        tile.roomType === 'vegetation',
    })),
  );

  const tempState: TacticalGameState = { ...state, tiles };
  const newlyTriggeredSurprises: string[] = [];

  for (const ff of state.firefighters) {
    if (ff.status === 'incapacitated') continue;

    const standingTile = tiles[ff.pos.y][ff.pos.x];
    // Smoke dramatically restricts how far a firefighter can see
    let sightRange = ff.specialty === 'search_rescue' ? 5 : 4;
    if (standingTile.smoke === 1) sightRange = Math.max(2, sightRange - 1);
    if (standingTile.smoke === 2) sightRange = 2;
    if (standingTile.smoke >= 3) sightRange = 1;
    if (standingTile.smoke >= 1 && ff.perks?.includes('sr_smoke_vision')) {
      sightRange += 1;
    }

    const hasGasDetector =
      ff.specialty === 'hazmat' ||
      ff.perks?.includes('haz_detect') ||
      ff.equipment.some((e) => e.kind === 'gas_detector');
    const hazDetectRadius = ff.perks?.includes('haz_detect') ? 3 : 2;

    for (let y = 0; y < state.height; y++) {
      for (let x = 0; x < state.width; x++) {
        const dist = manhattan(ff.pos, { x, y });
        const tile = tiles[y][x];
        const isHazardTile =
          (tile.gas ?? 0) > 0 ||
          Boolean(tile.electricalPanel) ||
          Boolean(tile.electrified) ||
          Boolean(tile.gasValve) ||
          Boolean(tile.hazardFuel);

        if (hasGasDetector && isHazardTile && dist <= hazDetectRadius) {
          tile.explored = true;
          tile.visible = true;
          if (tile.hiddenSurprise && !tile.surpriseTriggered) {
            tile.surpriseTriggered = true;
            newlyTriggeredSurprises.push(tile.hiddenSurprise);
          }
          continue;
        }

        if (dist > sightRange) continue;
        if (hasClearLine(tempState, ff.pos, { x, y }, sightRange, 'sight')) {
          tile.visible = true;
          tile.explored = true;
          if (tile.hiddenSurprise && !tile.surpriseTriggered) {
            tile.surpriseTriggered = true;
            newlyTriggeredSurprises.push(tile.hiddenSurprise);
          }
        }
      }
    }
  }

  if (newlyTriggeredSurprises.length === 0) {
    return evaluateReconnaissance({
      ...state,
      tiles,
    });
  }

  const prevSurprises = state.surprisesDiscovered ?? [];
  return evaluateReconnaissance({
    ...state,
    tiles,
    surprisesDiscovered: [...prevSurprises, ...newlyTriggeredSurprises],
    fieldAlert: newlyTriggeredSurprises[0],
    actionLog: [
      ...newlyTriggeredSurprises.map((s) => `[DESCOBERTA EM CAMPO] ${s}`),
      ...state.actionLog,
    ].slice(0, 18),
  });
}
