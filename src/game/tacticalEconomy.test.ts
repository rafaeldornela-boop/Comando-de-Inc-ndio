import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getValidTargetsForMode,
  performFoamAttack,
  performHoseLineAction,
  performLadderAction,
} from './actions';
import {
  createInitialCampaignState,
  getDispatchCandidateRoster,
  hasStationUpgrade,
  purchaseStationUpgrade,
} from './campaign';
import {
  applyProceduralVariationToBlueprint,
  generateCityDutyBoard,
} from './cityDuty';
import { evaluateFirefighterActions } from './contextualAdvisor';
import { createInitialMissionState, endPlayerTurn } from './engine';
import {
  MISSION_POSTO_HORIZONTE,
  MISSION_RESIDENCIA_ALMEIDA,
  MISSION_SOBRADO_AURORA,
} from './missions';
import {
  applyPreparationPlanToFirefighters,
  computeDispatchPrestigeCost,
  createDefaultPreparationPlan,
  getAbtLockerInventory,
  getRemainingAbtLocker,
  validatePreparationPlan,
} from './operations';
import {
  advanceWindForTurn,
  buildWindState,
  classifyTileFire,
  FOAM_CONFIG,
  getWindSpreadBonus,
} from './tacticalDepth';

test('Pillar 2: Fire Class A/B/C classification covers solids, flammable liquids/gas, and live electrical', () => {
  const state = createInitialMissionState(MISSION_POSTO_HORIZONTE, 'playing');

  // Class C: electrified tile takes priority
  const elecTile = {
    ...state.tiles[2][2],
    fire: 1,
    electrified: true,
    electricalPanel: true,
    electricalShutoff: false,
  };
  assert.equal(classifyTileFire(elecTile), 'C');

  // Class B: flammable fuel / gas
  const fuelTile = {
    ...state.tiles[2][2],
    fire: 2,
    electrified: false,
    electricalPanel: false,
    hazardFuel: true,
  };
  assert.equal(classifyTileFire(fuelTile), 'B');

  // Class A: standard solid combustibles
  const solidTile = {
    ...state.tiles[2][2],
    fire: 2,
    electrified: false,
    electricalPanel: false,
    hazardFuel: false,
    gas: 0,
    combustible: 'medium' as const,
  };
  assert.equal(classifyTileFire(solidTile), 'A');
});

test('Pillar 2: Foam LGE extinguishes Class B fuel, lays foam blanket, consumes LGE, and blocks Class C shock', () => {
  let state = createInitialMissionState(MISSION_POSTO_HORIZONTE, 'playing');
  const ff = state.firefighters[0];

  // Position firefighter near ABT and connect hose line
  const truckPos = state.waterSystem.truckPos;
  ff.pos = { x: truckPos.x + 1, y: truckPos.y };
  const conn = performHoseLineAction(state, ff.id, truckPos);
  assert.equal(conn.ok, true);
  state = conn.state;

  // Create a Class B burning fuel tile in line of sight
  const targetPos = { x: ff.pos.x + 1, y: ff.pos.y };
  state.tiles[targetPos.y][targetPos.x].fire = 2;
  state.tiles[targetPos.y][targetPos.x].hazardFuel = true;
  state.tiles[targetPos.y][targetPos.x].electrified = false;

  const foamBefore = state.waterSystem.foamLiters ?? 0;
  const foamRes = performFoamAttack(state, ff.id, targetPos);
  assert.equal(foamRes.ok, true, foamRes.message);
  assert.equal(foamRes.state.tiles[targetPos.y][targetPos.x].fire, 0);
  assert.equal(foamRes.state.tiles[targetPos.y][targetPos.x].hazardFuel, false);
  assert.equal(
    foamRes.state.tiles[targetPos.y][targetPos.x].foamBlanketTurns,
    FOAM_CONFIG.blanketTurns,
  );
  assert.equal(
    foamRes.state.waterSystem.foamLiters,
    foamBefore - FOAM_CONFIG.dischargeLiters,
  );

  // Class C electrified tile must be refused safely
  const elecState = foamRes.state;
  const elecTarget = { x: ff.pos.x + 1, y: ff.pos.y };
  elecState.tiles[elecTarget.y][elecTarget.x].fire = 1;
  elecState.tiles[elecTarget.y][elecTarget.x].electrified = true;
  const blocked = performFoamAttack(elecState, ff.id, elecTarget);
  assert.equal(blocked.ok, false);
  assert.match(blocked.message, /Classe C/i);
});

test('Pillar 2: ABT Ladder action ascends to 2nd floor balcony on OC-07 and descends cleanly', () => {
  const state = createInitialMissionState(MISSION_SOBRADO_AURORA, 'playing');
  const ff = state.firefighters[0];

  // Locate the 2nd floor ladder access tile
  let ladderPos: { x: number; y: number } | null = null;
  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) {
      if (state.tiles[y][x].isLadderAccess) {
        ladderPos = { x, y };
      }
    }
  }
  assert.ok(ladderPos, 'OC-07 must have an ABT ladder access tile');

  // Place firefighter at the base of the ladder (1st floor adjacent)
  ff.pos = { x: ladderPos.x - 1, y: ladderPos.y };
  const validUp = getValidTargetsForMode(state, ff, 'ladder');
  assert.ok(
    validUp.some((p) => p.x === ladderPos!.x && p.y === ladderPos!.y),
    'Ladder target on 2nd floor should be valid from ground base',
  );

  const ascend = performLadderAction(state, ff.id, ladderPos);
  assert.equal(ascend.ok, true, ascend.message);
  const movedFf = ascend.state.firefighters.find((f) => f.id === ff.id)!;
  assert.deepEqual(movedFf.pos, ladderPos);

  // Descend back down via ladder
  const descend = performLadderAction(ascend.state, ff.id, { x: ladderPos.x - 1, y: ladderPos.y });
  assert.equal(descend.ok, true, descend.message);
  const downFf = descend.state.firefighters.find((f) => f.id === ff.id)!;
  assert.deepEqual(downFf.pos, { x: ladderPos.x - 1, y: ladderPos.y });
});

test('Pillar 2: Contextual advisor exposes Foam LGE [Y] and Ladder [G] actions and wind shifts per turn', () => {
  const state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');
  assert.ok(state.wind, 'Initial mission state should include active wind');

  const actions = evaluateFirefighterActions(state, state.firefighters[0]);
  const foamAct = actions.find((a) => a.mode === 'foam');
  const ladderAct = actions.find((a) => a.mode === 'ladder');
  assert.ok(foamAct && foamAct.keyHint === 'Y');
  assert.ok(ladderAct && ladderAct.keyHint === 'G');

  // Wind spread bonus favors downwind direction over upwind
  const strongEast = buildWindState('E', 28);
  assert.ok(getWindSpreadBonus(strongEast, 1, 0) > 0);
  assert.ok(getWindSpreadBonus(strongEast, -1, 0) < 0);

  // Wind shifts cleanly on turn progression
  const shifted = advanceWindForTurn(strongEast, 0.9, 3);
  assert.ok(shifted.wind.speedKmh >= 4 && shifted.wind.speedKmh <= 42);

  const afterTurn = endPlayerTurn(state);
  assert.ok(afterTurn.wind);
});

test('Pillar 3: City Duty Map generates deterministic shift calls & procedural variation mutates blueprint safely', () => {
  const boardA = generateCityDutyBoard(2, 5, { residencia_almeida: { bestGrade: 'A' } });
  const boardB = generateCityDutyBoard(2, 5, { residencia_almeida: { bestGrade: 'A' } });
  const boardC = generateCityDutyBoard(2, 6, {});

  assert.equal(boardA.calls.length, 6);
  assert.deepEqual(
    boardA.calls.map((c) => `${c.missionId}:${c.proceduralSeed}`),
    boardB.calls.map((c) => `${c.missionId}:${c.proceduralSeed}`),
  );
  assert.notEqual(
    boardA.calls.map((c) => c.proceduralSeed).join(','),
    boardC.calls.map((c) => c.proceduralSeed).join(','),
  );

  const varied = applyProceduralVariationToBlueprint(MISSION_RESIDENCIA_ALMEIDA, 4321);
  assert.notEqual(varied.config.seed, MISSION_RESIDENCIA_ALMEIDA.config.seed);
  assert.match(varied.config.subtitle, /VAR-4321/);
  const baseTiles = MISSION_RESIDENCIA_ALMEIDA.createTiles();
  const variedTiles = varied.createTiles();
  assert.equal(variedTiles.length, baseTiles.length);
  // Safe zone remains fire-free
  assert.equal(variedTiles[1][0].fire, 0);
});

test('Pillar 3: Dispatch supports up to 8 firefighters, prestige cost preview, and abt_locker_plus expanded stock', () => {
  let campaign = createInitialCampaignState();
  // Legacy roster remains 4, dispatch candidate roster expands to 8
  assert.equal(campaign.roster.length, 4);
  const candidates = getDispatchCandidateRoster(campaign);
  assert.equal(candidates.length, 8);

  const plan = createDefaultPreparationPlan(MISSION_RESIDENCIA_ALMEIDA.config, campaign);
  // Select 6 firefighters (4 free + 2 reserves = 30 prestige) + 1 pre-support (10) + abt_locker_plus (40) = 80 prestige
  plan.selectedRosterIds = ['ff_1', 'ff_2', 'ff_3', 'ff_4', 'ff_5', 'ff_6'];
  plan.preRequestedSupports = ['ambulancia'];
  plan.purchaseAbtLockerPlus = true;

  const cost = computeDispatchPrestigeCost(plan, MISSION_RESIDENCIA_ALMEIDA.config, campaign);
  assert.equal(cost.totalCost, 80);
  assert.equal(cost.remainingReputation, 20);
  assert.equal(cost.affordable, true);

  // With abt_locker_plus, thermal_camera stock rises from 1 to 2
  const expandedInv = getAbtLockerInventory(true);
  const thermalSpec = expandedInv.find((i) => i.kind === 'thermal_camera')!;
  assert.equal(thermalSpec.quantity, 2);

  plan.extraEquipmentByFf.ff_1 = 'thermal_camera';
  plan.extraEquipmentByFf.ff_5 = 'thermal_camera';
  const remaining = getRemainingAbtLocker(plan, true);
  assert.equal(remaining.thermal_camera, 0);

  const validation = validatePreparationPlan(plan, MISSION_RESIDENCIA_ALMEIDA.config, campaign);
  assert.equal(validation.ok, true, validation.errors.join('; '));

  // Applying preparation plan spawns all 6 firefighters cleanly on distinct tiles
  const tiles = MISSION_RESIDENCIA_ALMEIDA.createTiles();
  const deployed = applyPreparationPlanToFirefighters(
    MISSION_RESIDENCIA_ALMEIDA.createFirefighters(),
    campaign,
    plan,
    tiles,
  );
  assert.equal(deployed.length, 6);
  const coordSet = new Set(deployed.map((f) => `${f.pos.x},${f.pos.y}`));
  assert.equal(coordSet.size, 6, 'All 6 deployed firefighters should occupy distinct tiles');

  // Purchasing abt_locker_plus permanently deducts 40 prestige and expands LGE tank to 180 L
  campaign = purchaseStationUpgrade(campaign, 'abt_locker_plus');
  assert.equal(hasStationUpgrade(campaign, 'abt_locker_plus'), true);
  assert.equal(campaign.reputation, 60);

  const stateWithPlus = createInitialMissionState(
    MISSION_RESIDENCIA_ALMEIDA,
    'playing',
    campaign,
  );
  assert.equal(stateWithPlus.waterSystem.maxFoamLiters, FOAM_CONFIG.expandedTankLiters);
});
