import test from 'node:test';
import assert from 'node:assert/strict';
import {
  performBreach,
  performCallReinforcement,
  performCarryOrDrop,
  performConnectHydrant,
  performDisconnectHoseLine,
  performEstablishHoseLine,
  performFightFire,
  performFirstAid,
  performHoseLineAction,
  performInspect,
  performIsolate,
  performMove,
  performPositionTruck,
  performProtect,
  performReconnectBestHoseLine,
  performRefillTruckFromHydrant,
  performResupply,
  performSupport,
  performThermalScan,
  performToggleEdge,
  performTradeEquipment,
  toggleFirefighterSquad,
  toggleScba,
} from './actions';
import {
  computeHosePath,
  getFirefighterHoseLine,
  getHoseLineLength,
  simulateWaterSystemTurn,
  TRUCK_SOURCE_ID,
  WATER_CONFIG,
} from './water';
import { simulateFireAndSmokeTurn } from './fire';
import { simulateHazardsTurn } from './hazards';
import {
  applyMissionOutcomeToCampaign,
  changeFirefighterClassAtStation,
  createInitialCampaignState,
  migrateCampaignState,
  trainFirefighterAtStation,
  treatFirefighterAtStation,
  unlockPerkForFirefighter,
} from './campaign';
import { canUnlockSkill, FIREFIGHTER_CLASS_LIST } from './classes';
import {
  buildPostOperationCommandEvaluation,
  buildSituationalAwarenessSnapshot,
  cancelOperationalOrder,
  getCommandCenterSummary,
  getPriorityRankedOrderKinds,
  getTileCertainty,
  issueOperationalOrder,
  ORDER_KIND_LIST,
  setOperationalPriorities,
  syncCommandAfterTurn,
  updateOperationalOrder,
} from './command';
import { executeOperationalOrderStep } from './commandExecution';
import { countActiveFires, createInitialMissionState, endPlayerTurn, evaluateMissionOutcome } from './engine';
import {
  computeFirefighterOperationalCondition,
  deriveVictimClinicalCondition,
  getScbaStatusLevel,
  getVictimMobilityMode,
} from './humanFactors';
import { computeReachableTiles, edgeKey, posEqual } from './map';
import {
  MISSION_CONDOMINIO_ACACIAS,
  MISSION_DEPOSITO_VERTICE,
  MISSION_PADARIA_CENTRAL,
  MISSION_POSTO_HORIZONTE,
  MISSION_RESIDENCIA_ALMEIDA,
  MISSION_SITIO_BOA_VISTA,
  MISSIONS,
} from './missions';
import {
  buildSituationalPrompts,
  evaluateFirefighterActions,
  getFirefighterTurnBadge,
  isHazardousDropTile,
} from './contextualAdvisor';
import { TRAINING_MODULES } from './trainingModules';
import {
  ABT_LOCKER_INVENTORY,
  createDefaultPreparationPlan,
  getDispatchReportForMission,
  getRemainingAbtLocker,
  markAllRadioRead,
  performRequestSupport,
  validatePreparationPlan,
} from './operations';
import {
  createInitialTutorialProgress,
  evaluateTutorialEvent,
  getContextualTutorialGuidance,
  restartTutorial,
  resumeTutorial,
  skipTutorial,
  TUTORIAL_STEPS,
} from './tutorial';

test('initial mission spawns 4 unique firefighters with 4 AP each and distinct loadouts', () => {
  const state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');
  assert.equal(state.firefighters.length, 4);
  assert.equal(state.turn, 1);

  for (const ff of state.firefighters) {
    assert.equal(ff.ap, 4);
    assert.equal(ff.maxAp, 4);
    assert.equal(ff.health, 100);
    assert.equal(ff.air, 100);
    assert.equal(ff.status, 'operational');
    assert.ok(ff.equipment.some((e) => e.kind === 'scba'));
  }

  // Distinct positions & specialties
  const specialties = new Set(state.firefighters.map((f) => f.specialty));
  assert.equal(specialties.size, 4);

  // Active fire exists in kitchen
  assert.ok(countActiveFires(state) >= 3);

  // Interior hidden rooms start unexplored (fog of war)
  assert.equal(state.tiles[1][9].explored, false); // Quarto Infantil
  assert.equal(state.tiles[5][9].explored, false); // Quarto Casal
});

test('individual movement consumes AP, respects doors/walls, and expands fog of war', () => {
  let state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');
  const helena = state.firefighters.find((f) => f.id === 'ff_2')!;
  assert.deepEqual(helena.pos, { x: 1, y: 5 });

  // Open side door (1,5 <-> 2,5) allows moving into Sala de Estar (2,5) for 1 AP
  const moveRes = performMove(state, 'ff_2', { x: 2, y: 5 });
  assert.equal(moveRes.ok, true);
  state = moveRes.state;
  const helenaAfter = state.firefighters.find((f) => f.id === 'ff_2')!;
  assert.deepEqual(helenaAfter.pos, { x: 2, y: 5 });
  assert.equal(helenaAfter.ap, 3);
  assert.equal(state.tiles[5][2].explored, true);

  // Cannot walk straight through exterior wall (from (1,4) to (2,4)): at 1 AP it is unreachable,
  // while at 4 AP Dijkstra detours through the open side door (1,5)->(2,5)->(2,4) for 3 AP.
  const lowApState = {
    ...state,
    firefighters: state.firefighters.map((f) => (f.id === 'ff_1' ? { ...f, ap: 1 } : f)),
  };
  const marcosBlocked = performMove(lowApState, 'ff_1', { x: 2, y: 4 });
  assert.equal(marcosBlocked.ok, false);

  const marcosDetour = performMove(state, 'ff_1', { x: 2, y: 4 });
  assert.equal(marcosDetour.ok, true);
  assert.equal(marcosDetour.state.firefighters.find((f) => f.id === 'ff_1')!.ap, 1);
});

test('doors can be opened/closed and locked doors require breaching', () => {
  let state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');
  // Place Rafael next to the locked door (8,4) <-> (8,3)
  state.firefighters[2].pos = { x: 8, y: 4 };

  // Trying to toggle locked door fails
  const toggleLocked = performToggleEdge(state, 'ff_3', { x: 8, y: 3 });
  assert.equal(toggleLocked.ok, false);

  // Breaching locked door succeeds for 1 AP (Rafael has breaching specialty + axe/halligan)
  const breachRes = performBreach(state, 'ff_3', { x: 8, y: 3 });
  assert.equal(breachRes.ok, true);
  state = breachRes.state;
  assert.equal(state.edges[edgeKey({ x: 8, y: 4 }, { x: 8, y: 3 })].doorState, 'breached');
  assert.equal(state.firefighters[2].ap, 3);

  // Now Rafael can walk right through into Quarto Infantil (8,3)
  const enterRes = performMove(state, 'ff_3', { x: 8, y: 3 });
  assert.equal(enterRes.ok, true);
});

test('hose and extinguisher reduce fire intensity and clear reignition embers', () => {
  let state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');
  // Reposition ABT to (0,5) so hose reaches Kitchen (3,2) in 8 cells, then connect Marcos's hose line
  state = performPositionTruck(state, { x: 0, y: 5 }).state;
  state.firefighters[0].pos = { x: 3, y: 2 };
  const connectRes = performEstablishHoseLine(state, 'ff_1', 'truck', TRUCK_SOURCE_ID);
  assert.equal(connectRes.ok, true);
  state = connectRes.state;
  state.firefighters[0].ap = 4;

  const hoseRes = performFightFire(state, 'ff_1', { x: 3, y: 1 }, 'hose');
  assert.equal(hoseRes.ok, true);
  state = hoseRes.state;
  assert.equal(state.tiles[1][3].fire, 0);
  assert.equal(state.firefighters[0].ap, 3);

  // Test ember suppression with extinguisher
  state.tiles[2][2].fire = 0;
  state.tiles[2][2].ember = true;
  const extRes = performFightFire(state, 'ff_1', { x: 2, y: 2 }, 'extinguisher');
  assert.equal(extRes.ok, true);
  state = extRes.state;
  assert.equal(state.tiles[2][2].ember, false);
});

test('thermal camera scans through smoke/walls and inspection reveals hidden victims', () => {
  let state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');
  // Move Helena (Thermal Camera) to Corredor (6,5) next to Master Bedroom
  state.firefighters[1].pos = { x: 6, y: 5 };

  const scanRes = performThermalScan(state, 'ff_2', { x: 7, y: 5 });
  assert.equal(scanRes.ok, true);
  state = scanRes.state;

  const victim1 = state.pois.find((p) => p.id === 'poi_victim_1')!;
  assert.equal(victim1.thermalIdentified, true);

  // False alarm in Banheiro (7,2) within range 4 of (7,5)? dist = 3 -> immediately ruled out as revealed!
  const falsePoi = state.pois.find((p) => p.id === 'poi_false_1')!;
  assert.equal(falsePoi.revealed, true);

  // Place Helena next to Victim 1 inside room to inspect, stabilize, and carry
  state.firefighters[1].pos = { x: 8, y: 5 };
  const inspectRes = performInspect(state, 'ff_2', { x: 9, y: 5 });
  assert.equal(inspectRes.ok, true);
  state = inspectRes.state;
  assert.equal(state.pois.find((p) => p.id === 'poi_victim_1')!.revealed, true);

  const aidRes = performFirstAid(state, 'ff_2', { x: 9, y: 5 });
  assert.equal(aidRes.ok, true);
  state = aidRes.state;
  assert.equal(state.pois.find((p) => p.id === 'poi_victim_1')!.stabilized, true);

  const carryRes = performCarryOrDrop(state, 'ff_2', { x: 9, y: 5 });
  assert.equal(carryRes.ok, true);
  state = carryRes.state;
  assert.equal(state.firefighters[1].carryingId, 'poi_victim_1');

  // Carrying slows non-paramedic movement (2 AP per step instead of 1 AP)
  state.firefighters[1].ap = 2;
  const reachableWhileCarrying = computeReachableTiles(state, state.firefighters[1]);
  assert.equal(reachableWhileCarrying.get('7,5')?.cost, 2);
});

test('teamwork actions: equipment trade, support AP boost, and ABT resupply', () => {
  let state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');
  // Marcos (1,4) and Helena (1,5) are adjacent in Safe Zone
  state.firefighters[0].air = 40;
  const resupplyRes = performResupply(state, 'ff_1');
  assert.equal(resupplyRes.ok, true);
  state = resupplyRes.state;
  assert.equal(state.firefighters[0].air, 100);

  // Trade equipment from Marcos to Helena
  const helenaEqBefore = state.firefighters[1].equipment.length;
  const tradeRes = performTradeEquipment(state, 'ff_1', { x: 1, y: 5 });
  assert.equal(tradeRes.ok, true);
  state = tradeRes.state;
  assert.equal(state.firefighters[1].equipment.length, helenaEqBefore + 1);

  // Support grants +1 AP to ally
  const rafaelApBefore = state.firefighters[2].ap;
  const supportRes = performSupport(state, 'ff_1', { x: 1, y: 6 });
  assert.equal(supportRes.ok, true);
  state = supportRes.state;
  assert.equal(state.firefighters[2].ap, rafaelApBefore + 1);
});

test('turn evolution advances fire, smoke, EPR air consumption, and heat/smoke injuries', () => {
  let state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');

  // Place Marcos in dense smoke with EPR active, and Rafael in smoke with EPR off
  state.firefighters[0].pos = { x: 3, y: 2 }; // smoke 2
  state.firefighters[2].pos = { x: 4, y: 2 }; // smoke 2
  const scbaOff = toggleScba(state, 'ff_3');
  state = scbaOff.state;

  state = endPlayerTurn(state);
  assert.equal(state.turn, 2);

  // Marcos protected health with SCBA, consumed air
  const marcos = state.firefighters.find((f) => f.id === 'ff_1')!;
  assert.ok(marcos.air < 100);
  assert.equal(marcos.ap, 4); // AP refreshed

  // Rafael took smoke inhalation damage without SCBA
  const rafael = state.firefighters.find((f) => f.id === 'ff_3')!;
  assert.ok(rafael.health < 100);
});

test('victory triggers when both victims are rescued and all fires are extinguished; defeat on collapse or lost victim', () => {
  // Victory case
  let winState = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');
  for (let y = 0; y < winState.height; y++) {
    for (let x = 0; x < winState.width; x++) {
      winState.tiles[y][x].fire = 0;
    }
  }
  for (const poi of winState.pois) {
    if (poi.kind === 'victim') poi.rescued = true;
  }
  winState = evaluateMissionOutcome(winState);
  assert.equal(winState.phase, 'victory');
  assert.equal(winState.outcome?.result, 'victory');
  assert.equal(winState.outcome?.victimsRescued, 2);

  // Defeat by structural collapse
  let collapseState = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');
  collapseState.structuralIntegrity = 0;
  collapseState = evaluateMissionOutcome(collapseState);
  assert.equal(collapseState.phase, 'defeat');
  assert.equal(collapseState.outcome?.result, 'defeat');

  // Defeat by lost victim
  let lostState = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');
  const v = lostState.pois.find((p) => p.kind === 'victim')!;
  v.lost = true;
  lostState = evaluateMissionOutcome(lostState);
  assert.equal(lostState.phase, 'defeat');
  assert.equal(posEqual(v.pos, { x: 9, y: 5 }), true);
});

test('containment line (protect) blocks fire spread into protected tile', () => {
  let state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');
  // Put Marcos at (4,4) with connected hose line and protect the open doorway tile (4,3)
  state.firefighters[0].pos = { x: 4, y: 4 };
  const conn = performEstablishHoseLine(state, 'ff_1', 'truck', TRUCK_SOURCE_ID);
  assert.equal(conn.ok, true);
  state = conn.state;
  const prot = performProtect(state, 'ff_1', { x: 4, y: 3 });
  assert.equal(prot.ok, true);
  state = prot.state;
  // Marcos has veteran_hose perk -> 2 turns of protection
  assert.equal(state.tiles[3][4].protectedTurns, 2);

  // Place roaring fire adjacent at (3,3) and run turn end: (4,3) must stay protected (fire = 0)
  state.tiles[3][3].fire = 3;
  state = endPlayerTurn(state);
  assert.equal(state.tiles[3][4].fire, 0);
  assert.equal(state.tiles[3][4].protectedTurns, 1);
});

test('isolate shuts off electrical panel & gas valve in Padaria Central', () => {
  let state = createInitialMissionState(MISSION_PADARIA_CENTRAL, 'playing');
  // Electrical panel is at (6,6), electrified floor at (6,5) and (5,5)
  assert.equal(state.tiles[5][6].electrified, true);
  state.firefighters[3].pos = { x: 5, y: 6 };
  const cutPower = performIsolate(state, 'ff_4', { x: 6, y: 6 });
  assert.equal(cutPower.ok, true);
  state = cutPower.state;
  assert.equal(state.tiles[6][6].electricalShutoff, true);
  assert.equal(state.tiles[5][6].electrified, false);
  assert.equal(state.hazardsIsolated, 1);

  // Gas valve is at (4,1)
  state.firefighters[3].pos = { x: 4, y: 2 };
  const closeGas = performIsolate(state, 'ff_4', { x: 4, y: 1 });
  assert.equal(closeGas.ok, true);
  state = closeGas.state;
  assert.equal(state.tiles[1][4].gasValveClosed, true);
  assert.equal(state.tiles[1][4].gas, 0);
  assert.equal(state.hazardsIsolated, 2);
});

test('gas + fire triggers gas explosion and industrial scenario initializes distinct layout', () => {
  let state = createInitialMissionState(MISSION_DEPOSITO_VERTICE, 'playing');
  assert.equal(state.mission.id, 'deposito_vertice');
  assert.equal(state.tiles[1][5].gasValve, true);

  // Force fire onto a gas-filled tile (4,2) to guarantee gas explosion on turn end
  state.tiles[2][4].gas = 2;
  state.tiles[2][4].fire = 1;
  const beforeIntegrity = state.structuralIntegrity;
  state = endPlayerTurn(state);
  assert.ok(state.lastTurnEvents.some((e) => e.kind === 'gas_explosion'));
  assert.ok(state.structuralIntegrity < beforeIntegrity);
  assert.equal(state.tiles[2][4].rubble, true);
});

test('squad Alfa/Bravo toggle and Turn 2 reinforcement dispatch', () => {
  let state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');
  assert.equal(state.firefighters[0].squad, 'alfa');
  const toggled = toggleFirefighterSquad(state, 'ff_1');
  assert.equal(toggled.ok, true);
  assert.equal(toggled.state.firefighters[0].squad, 'bravo');

  // Cannot call reinforcement on Turn 1
  const early = performCallReinforcement(toggled.state);
  assert.equal(early.ok, false);

  // Advance to Turn 2 and dispatch reinforcement
  state = endPlayerTurn(toggled.state);
  assert.equal(state.turn, 2);
  const reinf = performCallReinforcement(state);
  assert.equal(reinf.ok, true);
  assert.equal(reinf.state.firefighters.length, 5);
  assert.equal(reinf.state.firefighters[4].id, 'ff_5');
});

test('Quartel campaign progression awards XP, unlocks perks, and tracks persistent injuries', () => {
  let camp = createInitialCampaignState();
  // Train Rafael (+50 XP) and verify cycle flag
  camp = trainFirefighterAtStation(camp, 'ff_3');
  assert.equal(camp.trainingUsedThisCycle, true);
  assert.equal(camp.roster.find((r) => r.id === 'ff_3')!.xp, 50);

  // Simulate a victory with Marcos injured & high score
  let state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing', camp);
  state.firefighters[0].health = 40;
  state.firefighters[0].status = 'injured';
  state.hazardsIsolated = 2;
  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) state.tiles[y][x].fire = 0;
  }
  for (const poi of state.pois) {
    if (poi.kind === 'victim') poi.rescued = true;
  }
  state = evaluateMissionOutcome(state);
  assert.equal(state.phase, 'victory');
  assert.ok(['S', 'A', 'B'].includes(state.outcome!.grade));

  camp = applyMissionOutcomeToCampaign(camp, state);
  const marcos = camp.roster.find((r) => r.id === 'ff_1')!;
  assert.equal(marcos.injuryMissionsRemaining, 1);
  assert.ok(marcos.level >= 2);
  assert.ok(marcos.skillPoints >= 1);

  // Unlock perk and treat injury at Quartel
  camp = unlockPerkForFirefighter(camp, 'ff_1', 'tactical_ap');
  assert.ok(camp.roster.find((r) => r.id === 'ff_1')!.perks.includes('tactical_ap'));

  camp = treatFirefighterAtStation(camp, 'ff_1');
  assert.equal(camp.roster.find((r) => r.id === 'ff_1')!.injuryMissionsRemaining, 0);

  // Next mission hydrates Marcos with 5 AP from tactical_ap perk!
  const nextMission = createInitialMissionState(MISSION_PADARIA_CENTRAL, 'playing', camp);
  assert.equal(nextMission.firefighters[0].maxAp, 5);
});

test('5 firefighter classes switch cleanly at Quartel, apply loadouts, and preserve XP/perks', () => {
  assert.equal(FIREFIGHTER_CLASS_LIST.length, 5);

  let camp = createInitialCampaignState();
  // Train Helena (+50 XP) and unlock Tier 1 Busca e Salvamento perk before changing class
  camp = trainFirefighterAtStation(camp, 'ff_2');
  camp.roster = camp.roster.map((r) =>
    r.id === 'ff_2' ? { ...r, skillPoints: 2 } : r,
  );
  camp = unlockPerkForFirefighter(camp, 'ff_2', 'sr_smoke_vision');
  assert.ok(camp.roster.find((r) => r.id === 'ff_2')!.perks.includes('sr_smoke_vision'));

  // Switch Helena to Produtos Perigosos (training already used, costs 15 prestige)
  const repBefore = camp.reputation;
  camp = changeFirefighterClassAtStation(camp, 'ff_2', 'produtos_perigosos');
  const helena = camp.roster.find((r) => r.id === 'ff_2')!;
  assert.equal(helena.classId, 'produtos_perigosos');
  assert.equal(helena.xp, 80); // 30 initial + 50 training preserved
  assert.ok(helena.perks.includes('sr_smoke_vision')); // Unlocked perk preserved
  assert.equal(camp.reputation, repBefore - 15);

  // Hydrating next mission gives Helena the HazMat kit (gas_detector + extinguisher + scba)
  const mission = createInitialMissionState(MISSION_DEPOSITO_VERTICE, 'playing', camp);
  const helenaInField = mission.firefighters.find((f) => f.id === 'ff_2')!;
  assert.equal(helenaInField.classId, 'produtos_perigosos');
  assert.equal(helenaInField.specialty, 'hazmat');
  assert.ok(helenaInField.equipment.some((e) => e.kind === 'gas_detector'));
});

test('class skill trees enforce tier prerequisites and apply concrete tactical effects', () => {
  // Cannot unlock Tier 2 before Tier 1
  const blockedTier2 = canUnlockSkill(['veteran_hose'], 3, 'combatente', 'comb_overhaul');
  assert.equal(blockedTier2.ok, false);

  // Cannot unlock another class skill
  const wrongClass = canUnlockSkill([], 3, 'combatente', 'haz_detect');
  assert.equal(wrongClass.ok, false);

  // Can unlock Tier 1 -> Tier 2 -> Tier 3 in order
  let camp = createInitialCampaignState();
  camp.roster = camp.roster.map((r) =>
    r.id === 'ff_1' ? { ...r, skillPoints: 4 } : r,
  );
  camp = unlockPerkForFirefighter(camp, 'ff_1', 'comb_jet_control');
  camp = unlockPerkForFirefighter(camp, 'ff_1', 'comb_overhaul');
  camp = unlockPerkForFirefighter(camp, 'ff_1', 'comb_master_line');
  const marcosRoster = camp.roster.find((r) => r.id === 'ff_1')!;
  assert.ok(marcosRoster.perks.includes('comb_jet_control'));
  assert.ok(marcosRoster.perks.includes('comb_overhaul'));
  assert.ok(marcosRoster.perks.includes('comb_master_line'));
  assert.equal(marcosRoster.skillPoints, 0);

  // Concrete effect 1: comb_jet_control extends hose range to 3 tiles in open living room (2,5 -> 5,5)
  let state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing', camp);
  state.firefighters[0].pos = { x: 2, y: 5 };
  const conn = performEstablishHoseLine(state, 'ff_1', 'truck', TRUCK_SOURCE_ID);
  assert.equal(conn.ok, true);
  state = conn.state;
  state.tiles[5][5].fire = 2;
  state.tiles[5][3].fire = 0;
  state.tiles[5][4].fire = 0;
  const longHose = performFightFire(state, 'ff_1', { x: 5, y: 5 }, 'hose');
  assert.equal(longHose.ok, true);
  assert.equal(longHose.state.tiles[5][5].fire, 0);
  // comb_overhaul prevents embers
  assert.equal(longHose.state.tiles[5][5].ember, false);

  // Concrete effect 2: sr_quick_locate reveals victims immediately on thermal scan
  const scanState = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');
  scanState.firefighters[1].perks = ['sr_smoke_vision', 'sr_thermal_sweep', 'sr_quick_locate'];
  scanState.firefighters[1].pos = { x: 6, y: 5 };
  const scanRes = performThermalScan(scanState, 'ff_2', { x: 7, y: 5 });
  assert.equal(scanRes.ok, true);
  assert.equal(scanRes.state.pois.find((p) => p.id === 'poi_victim_1')!.revealed, true);

  // Concrete effect 3: haz_containment isolates gas valve at range 2, purges room gas, and grants +1 AP
  const hazState = createInitialMissionState(MISSION_DEPOSITO_VERTICE, 'playing');
  hazState.firefighters[0].classId = 'produtos_perigosos';
  hazState.firefighters[0].specialty = 'hazmat';
  hazState.firefighters[0].perks = ['haz_detect', 'haz_containment'];
  hazState.firefighters[0].pos = { x: 3, y: 1 }; // 2 tiles west of gas valve at (5,1) inside same boiler room
  const apBefore = hazState.firefighters[0].ap;
  const isoRes = performIsolate(hazState, 'ff_1', { x: 5, y: 1 });
  assert.equal(isoRes.ok, true);
  assert.equal(isoRes.state.tiles[1][5].gasValveClosed, true);
  assert.equal(isoRes.state.tiles[2][5].gas, 0); // Entire room gas purged!
  assert.equal(isoRes.state.firefighters[0].ap, apBefore); // -1 AP + 1 bonus AP
});

test('individualized XP rewards active firefighters more than passive teammates', () => {
  let state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');
  // Marcos connects hose line and actively extinguishes fire, while Beatriz stays passive
  state = performPositionTruck(state, { x: 0, y: 5 }).state;
  state.firefighters[0].pos = { x: 3, y: 2 };
  state = performEstablishHoseLine(state, 'ff_1', 'truck', TRUCK_SOURCE_ID).state;
  const f1 = performFightFire(state, 'ff_1', { x: 3, y: 1 }, 'hose');
  assert.equal(f1.ok, true);
  state = f1.state;

  // Clear remaining fires & mark victims rescued to finish mission
  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) state.tiles[y][x].fire = 0;
  }
  for (const poi of state.pois) {
    if (poi.kind === 'victim') poi.rescued = true;
  }
  state = evaluateMissionOutcome(state);
  assert.equal(state.phase, 'victory');
  assert.ok(state.outcome?.individualXp);

  const marcosXp = state.outcome!.individualXp!['ff_1']!;
  const beatrizXp = state.outcome!.individualXp!['ff_4']!;
  assert.ok(marcosXp.totalXp > beatrizXp.totalXp);
});

test('legacy v2 campaign state migrates cleanly to v3 with inferred classId and preserved progress', () => {
  const legacyV2 = {
    version: 2,
    day: 4,
    reputation: 145,
    hardcoreMode: true,
    trainingUsedThisCycle: false,
    roster: [
      {
        id: 'ff_1',
        name: 'Sgt. Marcos',
        callsign: 'ALFA-1',
        specialty: 'firefighting',
        specialtyLabel: 'Combate a Incêndio',
        archetype: 'Veterano de Linha',
        bio: 'Bio teste',
        accentColor: '#EF4444',
        preferredSquad: 'alfa',
        xp: 80,
        level: 3,
        skillPoints: 2,
        perks: ['veteran_hose', 'tactical_ap'],
        injuryMissionsRemaining: 0,
        kia: false,
        missionsCompleted: 3,
        victimsRescued: 4,
      },
    ],
    completedMissions: {
      residencia_almeida: { bestGrade: 'A', bestScore: 88, bestTurns: 6, runs: 2 },
    },
    operationsLog: ['Dia 3: teste'],
  };

  const migrated = migrateCampaignState(legacyV2 as unknown as Parameters<typeof migrateCampaignState>[0]);
  assert.equal(migrated.version, 3);
  assert.equal(migrated.day, 4);
  assert.equal(migrated.reputation, 145);
  assert.equal(migrated.hardcoreMode, true);
  assert.equal(migrated.roster.length, 4);
  assert.equal(migrated.roster[0].classId, 'combatente');
  assert.equal(migrated.roster[0].xp, 80);
  assert.equal(migrated.roster[0].level, 3);
  assert.deepEqual(migrated.roster[0].perks, ['veteran_hose', 'tactical_ap']);
});

test('decorative decorProps never block firefighter movement', () => {
  const state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');
  // Sala de Estar (2,5) and (3,5) have decorProps (plant_pot, lamp, sofa, rug)
  const tileWithDecor = state.tiles[5][2];
  assert.ok(tileWithDecor.decorProps && tileWithDecor.decorProps.length > 0);
  assert.equal(tileWithDecor.rubble, false);

  const helena = state.firefighters.find((f) => f.id === 'ff_2')!;
  const reachable = computeReachableTiles(state, helena);
  assert.ok(reachable.has('2,5'));
  assert.ok(reachable.has('3,5'));

  // All victims across all 3 scenarios have explicit visual profiles covering all body types & poses
  const allPois = [
    ...MISSION_RESIDENCIA_ALMEIDA.createPois(),
    ...MISSION_PADARIA_CENTRAL.createPois(),
    ...MISSION_DEPOSITO_VERTICE.createPois(),
  ].filter((p) => p.kind === 'victim');
  const bodyTypes = new Set(allPois.map((p) => p.victimProfile?.bodyType));
  const poses = new Set(allPois.map((p) => p.victimProfile?.pose));
  assert.equal(bodyTypes.size, 3);
  assert.equal(poses.size, 6);
});

// --- WATER SUPPLY, HYDRANTS & PHYSICAL HOSE LINE TESTS ---

test('water 1: ABT truck initializes with 1500 L water reservoir and all 3 scenarios provide hydrants', () => {
  const res = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');
  const pad = createInitialMissionState(MISSION_PADARIA_CENTRAL, 'playing');
  const dep = createInitialMissionState(MISSION_DEPOSITO_VERTICE, 'playing');

  assert.equal(res.waterSystem.truckWaterLiters, WATER_CONFIG.truckInitialWaterLiters);
  assert.equal(res.waterSystem.truckMaxWaterLiters, 1500);
  assert.ok(res.waterSystem.hydrants.length >= 2);
  assert.ok(pad.waterSystem.hydrants.length >= 2);
  assert.ok(dep.waterSystem.hydrants.length >= 2);
});

test('water 2: hose line establishes cleanly between ABT truck and firefighter (1 line per unit)', () => {
  let state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');
  const establish = performEstablishHoseLine(state, 'ff_1', 'truck', TRUCK_SOURCE_ID);
  assert.equal(establish.ok, true);
  state = establish.state;

  const line = getFirefighterHoseLine(state, 'ff_1');
  assert.ok(line);
  assert.equal(line.status, 'connected');
  assert.equal(line.sourceKind, 'truck');
  assert.equal(getHoseLineLength(line), 1); // (0,4) -> (1,4)
  assert.equal(state.firefighters[0].ap, 3);
  assert.equal(state.waterSystem.telemetry.hoseLinesEstablished, 1);

  // Re-establishing replaces previous line rather than duplicating
  const establishAgain = performEstablishHoseLine(state, 'ff_1', 'truck', TRUCK_SOURCE_ID);
  assert.equal(establishAgain.ok, true);
  assert.equal(establishAgain.state.waterSystem.hoseLines.length, 1);
});

test('water 3: hose path respects walls, closed/locked doors, open doors, and rubble obstacles', () => {
  const state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');

  // Cannot cut straight across exterior wall (1,4 -> 2,4); must route through open door (1,5 -> 2,5)
  const pathAroundWall = computeHosePath(state, { x: 0, y: 4 }, { x: 2, y: 4 }, 8);
  assert.ok(pathAroundWall);
  assert.equal(pathAroundWall.length - 1, 4); // (0,4)->(1,4)->(1,5)->(2,5)->(2,4)

  // Rubble on (2,5) blocks the only open entrance path into (2,4) within 8 cells
  state.tiles[5][2].rubble = true;
  const blockedByRubble = computeHosePath(state, { x: 0, y: 4 }, { x: 2, y: 4 }, 8);
  assert.equal(blockedByRubble, null);

  // Clear rubble and close door (1,5 <-> 2,5): path must fail while door is closed
  state.tiles[5][2].rubble = false;
  state.edges[edgeKey({ x: 1, y: 5 }, { x: 2, y: 5 })].doorState = 'closed';
  const blockedByDoor = computeHosePath(state, { x: 0, y: 4 }, { x: 2, y: 4 }, 8);
  assert.equal(blockedByDoor, null);
});

test('water 4: hose line enforces maximum length of 8 cells on establishment and movement', () => {
  let state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');
  // Place Marcos far inside right corridor (10,4) -> > 8 cells from ABT (0,4)
  state.firefighters[0].pos = { x: 10, y: 4 };
  const tooFar = performEstablishHoseLine(state, 'ff_1', 'truck', TRUCK_SOURCE_ID);
  assert.equal(tooFar.ok, false);

  // Connect at (0,4) -> (1,4) and open hallway->master_bedroom door (6,5 <-> 7,5)
  state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');
  state.edges[edgeKey({ x: 6, y: 5 }, { x: 7, y: 5 })].doorState = 'open';
  state = performEstablishHoseLine(state, 'ff_1', 'truck', TRUCK_SOURCE_ID).state;
  // Move inside open corridor to exact distance 8: (0,4)->(1,4)->(1,5)->(2,5)->(3,5)->(4,5)->(5,5)->(6,5)->(7,5) = 8 cells
  state.firefighters[0].pos = { x: 6, y: 5 };
  const atLimit = performMove(state, 'ff_1', { x: 7, y: 5 });
  assert.equal(atLimit.ok, true);
  state = atLimit.state;
  assert.equal(getFirefighterHoseLine(state, 'ff_1')!.status, 'connected');
  assert.equal(getHoseLineLength(getFirefighterHoseLine(state, 'ff_1')!), 8);

  // Stepping 1 cell further to (8,5) exceeds 8 cells and disconnects the hose line cleanly
  state.firefighters[0].ap = 4;
  const pullBeyond = performMove(state, 'ff_1', { x: 8, y: 5 });
  assert.equal(pullBeyond.ok, true);
  assert.equal(getFirefighterHoseLine(pullBeyond.state, 'ff_1')!.status, 'disconnected');
  assert.ok(pullBeyond.state.waterSystem.telemetry.supplyInterruptions >= 1);
});

test('water 5: firefighter without an active hose line cannot use the hose', () => {
  const state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');
  state.firefighters[0].pos = { x: 3, y: 2 };

  // No hose line connected -> performFightFire('hose') and hose-only performProtect MUST fail
  const attackNoLine = performFightFire(state, 'ff_1', { x: 3, y: 1 }, 'hose');
  assert.equal(attackNoLine.ok, false);
  assert.equal(state.waterSystem.truckWaterLiters, 1500);
});

test('water 6: water consumption occurs only on successful hose actions and never on failed attempts', () => {
  let state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');
  state = performPositionTruck(state, { x: 0, y: 5 }).state;
  state.firefighters[0].pos = { x: 3, y: 2 };
  state = performEstablishHoseLine(state, 'ff_1', 'truck', TRUCK_SOURCE_ID).state;
  state.firefighters[0].ap = 4;

  // Failed hose attempt on tile with NO fire must NOT consume water
  const miss = performFightFire(state, 'ff_1', { x: 4, y: 2 }, 'hose');
  assert.equal(miss.ok, false);
  assert.equal(miss.state.waterSystem.truckWaterLiters, 1500);

  // Successful hose attack consumes 250 L
  const hit = performFightFire(state, 'ff_1', { x: 3, y: 1 }, 'hose');
  assert.equal(hit.ok, true);
  state = hit.state;
  assert.equal(state.waterSystem.truckWaterLiters, 1500 - WATER_CONFIG.hoseAttackWaterLiters);

  // Successful hose containment line consumes 150 L
  const prot = performProtect(state, 'ff_1', { x: 4, y: 2 });
  assert.equal(prot.ok, true);
  state = prot.state;
  assert.equal(
    state.waterSystem.truckWaterLiters,
    1500 - WATER_CONFIG.hoseAttackWaterLiters - WATER_CONFIG.hoseProtectWaterLiters,
  );
});

test('water 7: hose combat is blocked when ABT reservoir reaches 0 L', () => {
  let state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');
  state = performPositionTruck(state, { x: 0, y: 5 }).state;
  state.firefighters[0].pos = { x: 3, y: 2 };
  state = performEstablishHoseLine(state, 'ff_1', 'truck', TRUCK_SOURCE_ID).state;
  state.waterSystem.truckWaterLiters = WATER_CONFIG.hoseAttackWaterLiters; // Exactly 1 shot left

  const lastShot = performFightFire(state, 'ff_1', { x: 3, y: 1 }, 'hose');
  assert.equal(lastShot.ok, true);
  state = lastShot.state;
  assert.equal(state.waterSystem.truckWaterLiters, 0);
  assert.equal(getFirefighterHoseLine(state, 'ff_1')!.status, 'no_water');

  // Next shot against remaining fire at (2,2) MUST fail
  const dryShot = performFightFire(state, 'ff_1', { x: 2, y: 2 }, 'hose');
  assert.equal(dryShot.ok, false);
});

test('water 8: hydrant requires proximity + 1 PA, supplies continuous water without draining ABT, enforces flow limit, and refills ABT', () => {
  let state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');
  const hyd = state.waterSystem.hydrants[0]; // (2,8), 600 L/min

  // Connecting from far away fails
  const farConn = performConnectHydrant(state, 'ff_1', hyd.pos);
  assert.equal(farConn.ok, false);

  // Move Marcos adjacent to hydrant (1,8) and connect (costs 1 PA, auto-couples his hose)
  state.firefighters[0].pos = { x: 1, y: 8 };
  const connHyd = performConnectHydrant(state, 'ff_1', hyd.pos);
  assert.equal(connHyd.ok, true);
  state = connHyd.state;
  assert.equal(state.waterSystem.hydrants[0].connected, true);
  assert.equal(getFirefighterHoseLine(state, 'ff_1')!.sourceKind, 'hydrant');

  // Drain ABT to 400 L, then fight fire using hydrant line -> ABT stays at 400 L!
  state.waterSystem.truckWaterLiters = 400;
  state.tiles[7][1].fire = 2;
  state.tiles[8][2].fire = 0;
  state.firefighters[0].ap = 4;
  const attack1 = performFightFire(state, 'ff_1', { x: 1, y: 7 }, 'hose');
  assert.equal(attack1.ok, true);
  state = attack1.state;
  assert.equal(state.waterSystem.truckWaterLiters, 400); // Unchanged!
  assert.equal(state.waterSystem.telemetry.hydrantWaterUsedLiters, WATER_CONFIG.hoseAttackWaterLiters);

  // Respect hydrant flow rate limit (600 L/min -> 3 shots of 200 L/min allowed per turn, 4th fails)
  state.tiles[7][1].fire = 3;
  state = performFightFire(state, 'ff_1', { x: 1, y: 7 }, 'hose').state;
  state.tiles[7][1].fire = 3;
  state = performFightFire(state, 'ff_1', { x: 1, y: 7 }, 'hose').state;
  state.tiles[7][1].fire = 3;
  state.firefighters[0].ap = 2;
  const overFlow = performFightFire(state, 'ff_1', { x: 1, y: 7 }, 'hose');
  assert.equal(overFlow.ok, false);

  // Refill ABT from connected hydrant (adjacent to hydrant at (1,8), ABT at (0,4) -> 6 cells <= 8)
  const refill = performRefillTruckFromHydrant(state, 'ff_1', hyd.id);
  assert.equal(refill.ok, true);
  state = refill.state;
  assert.equal(state.waterSystem.truckWaterLiters, 1000); // 400 + 600
  assert.equal(state.waterSystem.hydrants[0].supplyingTruck, true);
  assert.equal(state.waterSystem.telemetry.refillsCount, 1);

  // Next turn resets flow allowance and auto-refills ABT to 1500 L
  state = endPlayerTurn(state);
  assert.equal(state.waterSystem.truckWaterLiters, 1500);
});

test('water 9: hose line dynamically follows firefighter movement and handles door closure / disconnect', () => {
  let state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');
  state = performEstablishHoseLine(state, 'ff_1', 'truck', TRUCK_SOURCE_ID).state;
  // Move Marcos into (1,5) then through open door into Sala de Estar (2,5)
  state = performMove(state, 'ff_1', { x: 2, y: 5 }).state;
  const line = getFirefighterHoseLine(state, 'ff_1')!;
  assert.equal(line.status, 'connected');
  assert.deepEqual(line.path[line.path.length - 1], { x: 2, y: 5 });
  assert.equal(getHoseLineLength(line), 3);

  // Closing the door (1,5 <-> 2,5) cuts the hose route and alerts disconnection
  state.firefighters[1].pos = { x: 1, y: 5 };
  const closeDoor = performToggleEdge(state, 'ff_2', { x: 2, y: 5 });
  assert.equal(closeDoor.ok, true);
  assert.equal(getFirefighterHoseLine(closeDoor.state, 'ff_1')!.status, 'disconnected');

  // Reopen & test clean manual disconnect (0 PA)
  state = performDisconnectHoseLine(closeDoor.state, 'ff_1').state;
  assert.equal(getFirefighterHoseLine(state, 'ff_1'), undefined);
});

test('water 10: portable extinguishers continue working independently with 0 L in truck and no hose line', () => {
  let state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');
  state.waterSystem.truckWaterLiters = 0;
  // Beatriz (ff_4) has extinguisher and no hose line
  state.firefighters[3].pos = { x: 3, y: 2 };
  const extAttack = performFightFire(state, 'ff_4', { x: 3, y: 1 }, 'extinguisher');
  assert.equal(extAttack.ok, true);
  assert.equal(extAttack.state.tiles[1][3].fire, 0);
  assert.equal(extAttack.state.waterSystem.truckWaterLiters, 0);
});

test('water 11: firefighter classes and skill trees remain compatible with water supply', () => {
  let camp = createInitialCampaignState();
  camp.roster = camp.roster.map((r) => (r.id === 'ff_1' ? { ...r, skillPoints: 4 } : r));
  camp = unlockPerkForFirefighter(camp, 'ff_1', 'comb_jet_control');
  camp = unlockPerkForFirefighter(camp, 'ff_1', 'comb_overhaul');
  camp = unlockPerkForFirefighter(camp, 'ff_1', 'comb_master_line');

  let state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing', camp);
  state.firefighters[0].pos = { x: 2, y: 5 };
  state = performEstablishHoseLine(state, 'ff_1', 'truck', TRUCK_SOURCE_ID).state;
  const masterProt = performProtect(state, 'ff_1', { x: 4, y: 5 });
  assert.equal(masterProt.ok, true);
  // veteran_hose (2) + comb_master_line (+2) = 4 turns of containment + 150 L consumed
  assert.equal(masterProt.state.tiles[5][4].protectedTurns, 4);
  assert.equal(masterProt.state.waterSystem.truckWaterLiters, 1500 - WATER_CONFIG.hoseProtectWaterLiters);
});

test('water 12: final mission outcome report includes water used, refills, sources, lines, and interruptions', () => {
  let state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');
  state = performPositionTruck(state, { x: 0, y: 5 }).state;
  state.firefighters[0].pos = { x: 3, y: 2 };
  state = performEstablishHoseLine(state, 'ff_1', 'truck', TRUCK_SOURCE_ID).state;
  state = performFightFire(state, 'ff_1', { x: 3, y: 1 }, 'hose').state;

  // Connect hydrant & refill truck
  const hyd = state.waterSystem.hydrants[0];
  state.firefighters[1].pos = { x: 1, y: 8 };
  state = performConnectHydrant(state, 'ff_2', hyd.pos).state;
  state = performRefillTruckFromHydrant(state, 'ff_2', hyd.id).state;

  // Clear mission to produce final outcome snapshot
  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) state.tiles[y][x].fire = 0;
  }
  for (const poi of state.pois) {
    if (poi.kind === 'victim') poi.rescued = true;
  }
  const done = evaluateMissionOutcome(state);
  assert.equal(done.phase, 'victory');
  assert.ok(done.outcome?.waterReport);
  assert.equal(done.outcome!.waterReport!.totalWaterUsedLiters, WATER_CONFIG.hoseAttackWaterLiters);
  assert.equal(done.outcome!.waterReport!.refillsCount, 1);
  assert.equal(done.outcome!.waterReport!.hoseLinesEstablished, 1);
  assert.ok(done.outcome!.waterReport!.sourcesUsed.includes('Viatura ABT-04'));
  assert.ok(done.outcome!.waterReport!.sourcesUsed.includes(hyd.name));
});

// ============================================================================
// EXPANSION PACK TESTS: OC-04 CONDOMÍNIO, OC-05 POSTO, OC-06 SÍTIO RURAL
// ============================================================================

test('expansion 1: all 7 missions initialize cleanly with valid 12x9 grids, rooms, edges, and unique scenario types', () => {
  assert.equal(MISSIONS.length, 7);
  const ids = MISSIONS.map((m) => m.config.id);
  assert.deepEqual(ids, [
    'residencia_almeida',
    'padaria_central',
    'deposito_vertice',
    'condominio_acacias',
    'posto_horizonte',
    'sitio_boa_vista',
    'sobrado_aurora',
  ]);

  const scenarioTypes = new Set(MISSIONS.map((m) => m.config.scenarioType));
  assert.equal(scenarioTypes.size, 7);

  for (const bp of [MISSION_CONDOMINIO_ACACIAS, MISSION_POSTO_HORIZONTE, MISSION_SITIO_BOA_VISTA]) {
    const state = createInitialMissionState(bp, 'playing');
    assert.equal(state.width, 12);
    assert.equal(state.height, 9);
    assert.equal(state.tiles.length, 9);
    assert.equal(state.tiles[0].length, 12);
    assert.ok(Object.keys(state.edges).length > 10);
    assert.ok(countActiveFires(state) >= 3);
    assert.equal(state.waterSystem.truckWaterLiters, 1500);
    assert.equal(state.waterSystem.hydrants.length, 2);
  }
});

test('expansion 2: firefighters and ABT truck spawn cleanly in safe zones with zero overlaps in all 3 new missions', () => {
  for (const bp of [MISSION_CONDOMINIO_ACACIAS, MISSION_POSTO_HORIZONTE, MISSION_SITIO_BOA_VISTA]) {
    const state = createInitialMissionState(bp, 'playing');
    assert.equal(state.firefighters.length, 4);
    assert.deepEqual(state.waterSystem.truckPos, bp.config.truckInitialPos);
    const seen = new Set<string>();
    for (const ff of state.firefighters) {
      const k = `${ff.pos.x},${ff.pos.y}`;
      assert.equal(seen.has(k), false);
      seen.add(k);
      assert.equal(state.tiles[ff.pos.y][ff.pos.x].roomType, 'safe_zone');
      assert.equal(state.tiles[ff.pos.y][ff.pos.x].fire, 0);
      assert.equal(state.tiles[ff.pos.y][ff.pos.x].rubble, false);
    }
  }
});

test('expansion 3: victims and false alarms are distributed across distinct valid interior/incident tiles', () => {
  const expectedCounts = [
    { bp: MISSION_CONDOMINIO_ACACIAS, victims: 3, falseAlarms: 1 },
    { bp: MISSION_POSTO_HORIZONTE, victims: 3, falseAlarms: 1 },
    { bp: MISSION_SITIO_BOA_VISTA, victims: 2, falseAlarms: 1 },
  ];

  for (const { bp, victims, falseAlarms } of expectedCounts) {
    const state = createInitialMissionState(bp, 'playing');
    const vList = state.pois.filter((p) => p.kind === 'victim');
    const fList = state.pois.filter((p) => p.kind === 'false_alarm');
    assert.equal(vList.length, victims);
    assert.equal(fList.length, falseAlarms);

    const coords = new Set<string>();
    for (const poi of state.pois) {
      const key = `${poi.pos.x},${poi.pos.y}`;
      assert.equal(coords.has(key), false);
      coords.add(key);
      const tile = state.tiles[poi.pos.y][poi.pos.x];
      assert.ok(tile.roomType !== 'safe_zone');
      assert.equal(tile.fire, 0);
      assert.equal(tile.rubble, false);
    }
  }
});

test('expansion 4: scenario-specific hazards operate cleanly and Posto Horizonte fuel ignition is strictly deterministic', () => {
  // 4a. Condomínio: electrical panel & collective gas valve in Casa de Medidores
  let cond = createInitialMissionState(MISSION_CONDOMINIO_ACACIAS, 'playing');
  assert.equal(cond.tiles[2][8].electricalPanel, true);
  assert.equal(cond.tiles[2][10].gasValve, true);
  cond.firefighters[0].pos = { x: 8, y: 3 };
  const isoElec = performIsolate(cond, 'ff_1', { x: 8, y: 2 });
  assert.equal(isoElec.ok, true);
  assert.equal(isoElec.state.tiles[2][8].electricalShutoff, true);
  assert.equal(isoElec.state.tiles[4][8].electrified, false);

  // 4b. Posto Horizonte: isolating the fuel shutoff valve clears fuel leak and prevents ignition
  let postoSafe = createInitialMissionState(MISSION_POSTO_HORIZONTE, 'playing');
  assert.equal(postoSafe.tiles[5][5].gasValve, true);
  assert.equal(postoSafe.tiles[5][5].gasSourceKind, 'fuel');
  postoSafe.firefighters[0].pos = { x: 5, y: 4 };
  const isoFuel = performIsolate(postoSafe, 'ff_1', { x: 5, y: 5 });
  assert.equal(isoFuel.ok, true);
  assert.equal(isoFuel.state.tiles[5][5].gasValveClosed, true);
  assert.equal(isoFuel.state.tiles[5][5].gas, 0);
  // Even if fire enters (5,5) now, NO fuel explosion occurs because leak was isolated!
  isoFuel.state.tiles[5][5].fire = 2;
  const afterSafeTurn = endPlayerTurn(isoFuel.state);
  assert.equal(
    afterSafeTurn.lastTurnEvents.some((e) => e.label.includes('IGNIÇÃO DE COMBUSTÍVEL')),
    false,
  );

  // 4c. Posto Horizonte: deterministic ignition ONLY when fire directly reaches unisolated fuel vapors
  let postoIgnite = createInitialMissionState(MISSION_POSTO_HORIZONTE, 'playing');
  postoIgnite.tiles[5][5].fire = 1; // Fire touches active fuel vapor pool at (5,5)
  const afterIgniteTurn = endPlayerTurn(postoIgnite);
  assert.equal(
    afterIgniteTurn.lastTurnEvents.some((e) => e.label.includes('IGNIÇÃO DE COMBUSTÍVEL')),
    true,
  );
  assert.equal(afterIgniteTurn.tiles[5][5].gas, 0);
  assert.equal(afterIgniteTurn.tiles[5][5].fire, 3);
});

test('expansion 5: fire spreads in new maps and wet containment (aceiro) blocks rural wildfire advance', () => {
  // Rural wildfire advance across dry vegetation over turns
  let rural = createInitialMissionState(MISSION_SITIO_BOA_VISTA, 'playing');
  const initialRuralFires = countActiveFires(rural);
  rural = endPlayerTurn(rural);
  rural = endPlayerTurn(rural);
  assert.ok(countActiveFires(rural) >= initialRuralFires);

  // Wet containment line (aceiro úmido) placed via Proteger blocks fire from entering tile (6,2)
  let ruralAceiro = createInitialMissionState(MISSION_SITIO_BOA_VISTA, 'playing');
  ruralAceiro.firefighters[0].pos = { x: 5, y: 2 };
  ruralAceiro = performEstablishHoseLine(ruralAceiro, 'ff_1', 'truck', TRUCK_SOURCE_ID).state;
  const aceiro = performProtect(ruralAceiro, 'ff_1', { x: 6, y: 2 });
  assert.equal(aceiro.ok, true);
  assert.ok((aceiro.state.tiles[2][6].protectedTurns ?? 0) >= 2);
  const afterAceiroTurn = endPlayerTurn(aceiro.state);
  assert.equal(afterAceiroTurn.tiles[2][6].fire, 0);
});

test('expansion 6: water supply, hydrants/rural reservoirs, and hose lines operate across all 3 new occurrences', () => {
  for (const bp of [MISSION_CONDOMINIO_ACACIAS, MISSION_POSTO_HORIZONTE, MISSION_SITIO_BOA_VISTA]) {
    let state = createInitialMissionState(bp, 'playing');
    const hyd = state.waterSystem.hydrants[0];
    // Establish ABT hose line with hose-equipped firefighter ff_1
    const truckHose = performEstablishHoseLine(state, 'ff_1', 'truck', TRUCK_SOURCE_ID);
    assert.equal(truckHose.ok, true);
    state = truckHose.state;
    assert.equal(getFirefighterHoseLine(state, 'ff_1')!.status, 'connected');
    assert.equal(getFirefighterHoseLine(state, 'ff_1')!.sourceKind, 'truck');

    // Move hose-equipped ff_1 adjacent to the scenario's primary hydrant/rural reservoir & connect
    const adjX = hyd.pos.x > 0 ? hyd.pos.x - 1 : hyd.pos.x + 1;
    state.firefighters[0].pos = { x: adjX, y: hyd.pos.y };
    const hydConn = performConnectHydrant(state, 'ff_1', hyd.pos);
    assert.equal(hydConn.ok, true);
    state = hydConn.state;
    assert.equal(state.waterSystem.hydrants[0].connected, true);
    assert.equal(getFirefighterHoseLine(state, 'ff_1')!.sourceKind, 'hydrant');
  }
});

test('expansion 7: all 5 firefighter classes (including Produtos Perigosos) work properly in new occurrences', () => {
  let camp = createInitialCampaignState();
  // Assign all 4 squad members to distinct classes including Produtos Perigosos
  camp.roster[0] = { ...camp.roster[0], classId: 'combatente' };
  camp.roster[1] = { ...camp.roster[1], classId: 'busca_salvamento' };
  camp.roster[2] = { ...camp.roster[2], classId: 'salvamento_tecnico' };
  camp.roster[3] = { ...camp.roster[3], classId: 'produtos_perigosos' };

  // Test Hazmat (Produtos Perigosos) purging fuel vapors & isolating fuel leak in Posto Horizonte
  let posto = createInitialMissionState(MISSION_POSTO_HORIZONTE, 'playing', camp);
  const hazmat = posto.firefighters.find((f) => f.classId === 'produtos_perigosos')!;
  assert.ok(hazmat);
  hazmat.pos = { x: 5, y: 4 };
  const isoFuel = performIsolate(posto, hazmat.id, { x: 5, y: 5 });
  assert.equal(isoFuel.ok, true);
  // Produtos Perigosos isolation bonus also clears adjacent fuel vapors at (5,6) and (6,5)
  assert.equal(isoFuel.state.tiles[5][5].gas, 0);
  assert.equal(isoFuel.state.tiles[6][5].gas, 0);
  assert.equal(isoFuel.state.tiles[5][6].gas, 0);

  // Test Salvamento Técnico breaching locked apartment door in Condomínio Acácias
  let cond = createInitialMissionState(MISSION_CONDOMINIO_ACACIAS, 'playing', camp);
  const tech = cond.firefighters.find((f) => f.classId === 'salvamento_tecnico')!;
  tech.pos = { x: 6, y: 4 };
  const breachApt102 = performBreach(cond, tech.id, { x: 6, y: 3 });
  assert.equal(breachApt102.ok, true);
  assert.equal(breachApt102.state.edges[edgeKey({ x: 6, y: 4 }, { x: 6, y: 3 })].doorState, 'breached');
});

test('expansion 8: victory and defeat conditions evaluate accurately in the 3 new occurrences', () => {
  // Victory in Sítio Boa Vista
  let ruralWin = createInitialMissionState(MISSION_SITIO_BOA_VISTA, 'playing');
  for (let y = 0; y < ruralWin.height; y++) {
    for (let x = 0; x < ruralWin.width; x++) ruralWin.tiles[y][x].fire = 0;
  }
  for (const poi of ruralWin.pois) {
    if (poi.kind === 'victim') poi.rescued = true;
  }
  ruralWin = evaluateMissionOutcome(ruralWin);
  assert.equal(ruralWin.phase, 'victory');
  assert.ok(ruralWin.outcome);
  assert.equal(ruralWin.outcome!.victimsRescued, 2);

  // Defeat via structural collapse in Condomínio Acácias
  let condLose = createInitialMissionState(MISSION_CONDOMINIO_ACACIAS, 'playing');
  condLose.structuralIntegrity = 0;
  condLose = evaluateMissionOutcome(condLose);
  assert.equal(condLose.phase, 'defeat');
  assert.equal(condLose.outcome!.grade, 'F');
});

test('expansion 9: campaign persists completion, grade, score, and XP for new occurrences without erasing existing records', () => {
  let camp = createInitialCampaignState();
  // Seed legacy completion for OC-01
  camp.completedMissions['residencia_almeida'] = {
    bestGrade: 'A',
    bestScore: 860,
    bestTurns: 7,
    runs: 1,
  };

  // Complete OC-05 Posto Horizonte
  let posto = createInitialMissionState(MISSION_POSTO_HORIZONTE, 'playing', camp);
  for (let y = 0; y < posto.height; y++) {
    for (let x = 0; x < posto.width; x++) posto.tiles[y][x].fire = 0;
  }
  for (const poi of posto.pois) {
    if (poi.kind === 'victim') poi.rescued = true;
  }
  posto = evaluateMissionOutcome(posto);
  assert.equal(posto.phase, 'victory');

  camp = applyMissionOutcomeToCampaign(camp, posto);
  assert.equal(camp.completedMissions['residencia_almeida'].bestScore, 860);
  assert.ok(camp.completedMissions['posto_horizonte']);
  assert.equal(camp.completedMissions['posto_horizonte'].runs, 1);
  assert.ok(camp.roster[0].xp > 0 || camp.roster[0].level > 1);
});

test('expansion 10: original 3 missions and legacy campaign saves remain intact and compatible', () => {
  // Original 3 scenarios preserve titles, scenarioTypes, and initial setups
  assert.equal(MISSION_RESIDENCIA_ALMEIDA.config.scenarioType, 'residencia');
  assert.equal(MISSION_PADARIA_CENTRAL.config.scenarioType, 'comercial');
  assert.equal(MISSION_DEPOSITO_VERTICE.config.scenarioType, 'industrial');

  const legacySave = {
    day: 3,
    reputation: 120,
    completedMissions: {
      residencia_almeida: { bestGrade: 'B' as const, bestScore: 710, bestTurns: 9, runs: 1 },
    },
    roster: createInitialCampaignState().roster,
  };
  const migrated = migrateCampaignState(legacySave);
  assert.equal(migrated.day, 3);
  assert.equal(migrated.reputation, 120);
  assert.equal(migrated.completedMissions['residencia_almeida'].bestGrade, 'B');
  assert.equal(migrated.roster.length, 4);
});

// =============================================================================
// HUMAN BEHAVIOR, APH TRIAGE & OPERATIONAL CONDITION TESTS (12 REQUIRED AREAS)
// =============================================================================

test('human 1: smoke exposure progressively worsens victim clinical condition without exposing raw numbers in logs', () => {
  let state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');
  const victim = state.pois.find((p) => p.id === 'poi_victim_1')!;
  victim.revealed = true;
  victim.health = 88;
  victim.bleeding = false;
  victim.wounded = false;
  victim.smokeExposure = 0;
  victim.clinicalCondition = deriveVictimClinicalCondition(victim);
  assert.equal(victim.clinicalCondition, 'estavel');

  // Expose victim to dense smoke (level 3) for multiple turns
  state.tiles[victim.pos.y][victim.pos.x].smoke = 3;
  state.tiles[victim.pos.y][victim.pos.x].fire = 0;

  state = endPlayerTurn(state);
  const after1 = state.pois.find((p) => p.id === 'poi_victim_1')!;
  assert.ok((after1.smokeExposure ?? 0) > 0);
  assert.ok((after1.hazardExposureTurns ?? 0) >= 1);

  // Ensure victim hazard event uses qualitative clinical state, NEVER artificial "% vitalidade"
  const vEv = state.lastTurnEvents.find((e) => e.kind === 'victim_hazard');
  assert.ok(vEv);
  assert.ok(!vEv!.detail.includes('%'));

  // Further turns worsen condition toward grave/critico
  state.tiles[after1.pos.y][after1.pos.x].smoke = 3;
  state = endPlayerTurn(state);
  state.tiles[after1.pos.y][after1.pos.x].smoke = 3;
  state = endPlayerTurn(state);
  const after3 = state.pois.find((p) => p.id === 'poi_victim_1')!;
  assert.ok(after3.clinicalCondition === 'grave' || after3.clinicalCondition === 'critico');
});

test('human 2: heat and direct fire exposure aggravate victim clinical state and incapacitate conscious victims at critical threshold', () => {
  let state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');
  const victim = state.pois.find((p) => p.id === 'poi_victim_2')!;
  victim.revealed = true;
  victim.behaviorState = 'cooperative';
  victim.health = 65;
  victim.heatExposure = 0;

  // Trap adjacent tiles so victim experiences intense direct heat on tile
  state.tiles[victim.pos.y][victim.pos.x].fire = 2;
  state = endPlayerTurn(state);

  const after = state.pois.find((p) => p.id === 'poi_victim_2')!;
  assert.ok((after.heatExposure ?? 0) >= 20);
  assert.ok(after.clinicalCondition === 'grave' || after.clinicalCondition === 'critico');
});

test('human 3: panicked victim moves autonomously in an unsafe direction and disoriented victim wanders non-optimally', () => {
  let state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');
  const v = state.pois.find((p) => p.id === 'poi_victim_2')!;
  // Place revealed panicked victim in open Sala de Estar (4,5) with smoke to the east (5,5)
  v.pos = { x: 4, y: 5 };
  v.revealed = true;
  v.behaviorState = 'panicked';
  v.calmedByTeam = false;
  v.escortedBy = null;
  v.carriedBy = null;
  state.tiles[5][4].smoke = 1;
  state.tiles[5][5].smoke = 2; // unsafe east direction (farther from Safe Zone and heavier smoke)
  state.tiles[5][3].smoke = 0; // safer west direction

  const startPos = { ...v.pos };
  state = endPlayerTurn(state);

  const after = state.pois.find((p) => p.id === 'poi_victim_2')!;
  assert.equal(posEqual(after.pos, startPos), false, 'Panicked victim should move away from initial tile');
  assert.ok(
    state.lastTurnEvents.some((e) => e.kind === 'victim_moved'),
    'Turn events should record panicked victim movement',
  );
});

test('human 4: cooperative victim can be escorted on foot and accompanies the firefighter without heavy carry slowdown', () => {
  let state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');
  const v = state.pois.find((p) => p.id === 'poi_victim_2')!;
  v.pos = { x: 3, y: 5 };
  v.revealed = true;
  v.behaviorState = 'cooperative';
  v.trappedInRubble = false;
  if (v.victimProfile) v.victimProfile.conscious = true;

  // Position Helena (non-APH) adjacent at (2,5)
  state.firefighters[1].pos = { x: 2, y: 5 };
  state.firefighters[1].ap = 4;

  const escortRes = performCarryOrDrop(state, 'ff_2', { x: 3, y: 5 });
  assert.equal(escortRes.ok, true);
  state = escortRes.state;
  const helena = state.firefighters.find((f) => f.id === 'ff_2')!;
  assert.equal(helena.escortingVictimId, v.id);
  assert.equal(helena.carryingId, null);
  assert.equal(state.pois.find((p) => p.id === v.id)!.escortedBy, 'ff_2');

  // Escorting moves at normal 1 PA per step (not 2 PA heavy carry!)
  const reachable = computeReachableTiles(state, helena);
  assert.equal(reachable.get('1,5')?.cost, 1);

  // Moving into Safe Zone (1,5) rescues the escorted victim automatically!
  const moveRes = performMove(state, 'ff_2', { x: 1, y: 5 });
  assert.equal(moveRes.ok, true);
  state = moveRes.state;
  const rescuedV = state.pois.find((p) => p.id === v.id)!;
  assert.equal(rescuedV.rescued, true);
  assert.equal(rescuedV.escortedBy, null);
  assert.equal(state.firefighters.find((f) => f.id === 'ff_2')!.escortingVictimId, null);
});

test('human 5: incapacitated victims require physical carry and trapped victims require technical extrication before evacuation', () => {
  let state = createInitialMissionState(MISSION_POSTO_HORIZONTE, 'playing');
  const trapped = state.pois.find((p) => p.kind === 'victim' && p.trappedInRubble)!;
  assert.ok(trapped, 'Expected a trapped-in-rubble victim in Posto Horizonte');
  trapped.revealed = true;
  assert.equal(trapped.trappedInRubble, true);
  assert.equal(getVictimMobilityMode(trapped), 'trapped');

  // Place Rafael (Salvamento Técnico) adjacent to trapped victim
  const adjPos = { x: Math.max(0, trapped.pos.x - 1), y: trapped.pos.y };
  state.firefighters[2].pos = adjPos;
  state.firefighters[2].ap = 4;
  state.tiles[adjPos.y][adjPos.x].rubble = false;
  state.tiles[adjPos.y][adjPos.x].fire = 0;

  // Trying to carry/escort before extrication fails with guidance
  const blockedCarry = performCarryOrDrop(state, 'ff_3', trapped.pos);
  assert.equal(blockedCarry.ok, false);

  // Technical extrication via performBreach frees the victim
  const extricate = performBreach(state, 'ff_3', trapped.pos);
  assert.equal(extricate.ok, true);
  state = extricate.state;
  const freed = state.pois.find((p) => p.id === trapped.id)!;
  assert.equal(freed.trappedInRubble, false);
  assert.notEqual(freed.behaviorState, 'trapped');

  // Verify incapacitated victim in OC-01 requires physical carry (carryingId set)
  let resState = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');
  const incap = resState.pois.find((p) => p.id === 'poi_victim_1')!;
  incap.revealed = true;
  assert.equal(getVictimMobilityMode(incap), 'must_carry');
  resState.firefighters[1].pos = { x: incap.pos.x - 1, y: incap.pos.y };
  const carryRes = performCarryOrDrop(resState, 'ff_2', incap.pos);
  assert.equal(carryRes.ok, true);
  assert.equal(carryRes.state.firefighters[1].carryingId, incap.id);
});

test('human 6: APH care performs triage, hemorrhage control, wound care, calming, and 1-step transport prep with specialist advantage', () => {
  const baseState = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');
  const victim = baseState.pois.find((p) => p.id === 'poi_victim_1')!;
  victim.revealed = true;
  victim.health = 52;
  victim.bleeding = true;
  victim.wounded = true;
  victim.triageEvaluated = false;
  victim.transportPrepared = false;

  // Branch A: APH specialist (Beatriz, ff_4) treats victim in 1 step
  const aphState = structuredClone(baseState);
  aphState.firefighters[3].pos = { x: victim.pos.x - 1, y: victim.pos.y };
  const aphRes = performFirstAid(aphState, 'ff_4', victim.pos);
  assert.equal(aphRes.ok, true);
  assert.ok(!aphRes.message.includes('%'), 'APH message must not leak artificial clinical percentages');
  const vAfterAph = aphRes.state.pois.find((p) => p.id === 'poi_victim_1')!;
  assert.equal(vAfterAph.triageEvaluated, true);
  assert.ok(vAfterAph.triagePriority !== null);
  assert.equal(vAfterAph.hemorrhageControlled, true);
  assert.equal(vAfterAph.bleeding, false);
  assert.equal(vAfterAph.woundTreated, true);
  assert.equal(vAfterAph.stabilized, true);
  assert.equal(vAfterAph.transportPrepared, true);

  // Branch B: Non-APH firefighter (Marcos, ff_1) performs basic care in 1 step (no instant transportPrepared)
  const basicState = structuredClone(baseState);
  basicState.firefighters[0].pos = { x: victim.pos.x - 1, y: victim.pos.y };
  const basicRes = performFirstAid(basicState, 'ff_1', victim.pos);
  assert.equal(basicRes.ok, true);
  const vAfterBasic = basicRes.state.pois.find((p) => p.id === 'poi_victim_1')!;
  assert.equal(vAfterBasic.stabilized, true);
  assert.equal(vAfterBasic.transportPrepared, false);
  assert.ok(vAfterAph.health > vAfterBasic.health, 'APH specialist should provide stronger clinical stabilization');
});

test('human 7: SCBA/EPR air consumption emits low-air warning, triggers exposure on depletion, and refills at ABT', () => {
  let state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');
  state.firefighters[0].pos = { x: 3, y: 2 }; // smoke 2
  state.firefighters[0].air = 36; // will cross <= 30% on turn end!

  state = endPlayerTurn(state);
  const marcos = state.firefighters.find((f) => f.id === 'ff_1')!;
  assert.ok(marcos.air <= 30 && marcos.air > 0);
  assert.ok(
    state.lastTurnEvents.some((e) => e.kind === 'scba_low'),
    'Low SCBA air threshold should emit a scba_low warning event',
  );
  assert.equal(getScbaStatusLevel(marcos), 'critico');

  // Return to ABT / Safe Zone and resupply
  marcos.pos = { x: 1, y: 4 };
  marcos.ap = 4;
  const refill = performResupply(state, 'ff_1');
  assert.equal(refill.ok, true);
  const refilled = refill.state.firefighters.find((f) => f.id === 'ff_1')!;
  assert.equal(refilled.air, 100);
  assert.equal(getScbaStatusLevel(refilled), 'cheio');
});

test('human 8: exposure, heat, prolonged carry overload, and injuries drive firefighter operational conditions and AP capacity', () => {
  let state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');
  const ff = state.firefighters[0];
  assert.equal(computeFirefighterOperationalCondition(ff), 'normal');

  // Cansado via prolonged carry / exhaustion
  ff.exhaustion = 70;
  ff.carryTurns = 3;
  assert.equal(computeFirefighterOperationalCondition(ff), 'cansado');

  // Exposto via heat or smoke exposure
  ff.heat = 68;
  assert.equal(computeFirefighterOperationalCondition(ff), 'exposto');

  // Ferido via health <= 55
  ff.health = 45;
  assert.equal(computeFirefighterOperationalCondition(ff), 'ferido');

  // Verify endPlayerTurn applies AP reduction under overload/injury and incapacitation at 0 HP
  state.firefighters[0].health = 40;
  state.firefighters[0].pos = { x: 1, y: 4 };
  state = endPlayerTurn(state);
  const marcosAfter = state.firefighters.find((f) => f.id === 'ff_1')!;
  assert.equal(marcosAfter.operationalCondition, 'ferido');
  assert.equal(marcosAfter.maxAp, 3);

  marcosAfter.health = 0;
  state = endPlayerTurn(state);
  const marcosKo = state.firefighters.find((f) => f.id === 'ff_1')!;
  assert.equal(marcosKo.operationalCondition, 'incapacitado');
  assert.equal(marcosKo.ap, 0);
});

test('human 9: evacuation to safe zone sets referredForCare while abandoning a victim in active hazard flags abandonment and worsens condition', () => {
  let state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');
  const v = state.pois.find((p) => p.id === 'poi_victim_1')!;
  v.revealed = true;
  v.pos = { x: 4, y: 2 };
  state.tiles[2][4].smoke = 2;

  // Carry and drop victim directly inside dense smoke (hazard!)
  state.firefighters[1].pos = { x: 4, y: 2 };
  state.firefighters[1].ap = 4;
  state = performCarryOrDrop(state, 'ff_2', { x: 4, y: 2 }).state;
  const dropRes = performCarryOrDrop(state, 'ff_2', { x: 4, y: 2 });
  assert.equal(dropRes.ok, true);
  state = dropRes.state;
  assert.equal(state.pois.find((p) => p.id === v.id)!.abandonedInHazard, true);

  // Now pick up again and deliver to Safe Zone -> rescued + referredForCare + abandonment cleared
  state.firefighters[1].ap = 4;
  state = performCarryOrDrop(state, 'ff_2', { x: 4, y: 2 }).state;
  state.firefighters[1].pos = { x: 2, y: 5 };
  state.firefighters[1].ap = 4;
  const deliver = performMove(state, 'ff_2', { x: 1, y: 5 });
  assert.equal(deliver.ok, true);
  const saved = deliver.state.pois.find((p) => p.id === v.id)!;
  assert.equal(saved.rescued, true);
  assert.equal(saved.referredForCare, true);
  assert.equal(saved.abandonedInHazard, false);
});

test('human 10: campaign records human consequences (rescued, stabilized, referred, lost, sidelined) and migrates legacy saves cleanly', () => {
  let camp = createInitialCampaignState();
  let state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing', camp);
  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) state.tiles[y][x].fire = 0;
  }
  for (const poi of state.pois) {
    if (poi.kind === 'victim') {
      poi.rescued = true;
      poi.stabilized = true;
      poi.referredForCare = true;
    }
  }
  // Injure ff_1 so they require Quartel treatment
  state.firefighters[0].health = 40;
  state.firefighters[0].status = 'injured';
  state = evaluateMissionOutcome(state);
  assert.ok(state.outcome?.humanReport);
  assert.equal(state.outcome!.humanReport!.victimsRescued, 2);
  assert.equal(state.outcome!.humanReport!.victimsStabilized, 2);
  assert.equal(state.outcome!.humanReport!.victimsReferredForCare, 2);
  assert.equal(state.outcome!.humanReport!.firefightersNeedTreatment, 1);

  camp = applyMissionOutcomeToCampaign(camp, state);
  assert.equal(camp.humanMetrics?.victimsRescued, 2);
  assert.equal(camp.humanMetrics?.victimsStabilized, 2);
  assert.equal(camp.humanMetrics?.victimsReferredForCare, 2);
  assert.equal(camp.humanMetrics?.treatmentsRequired, 1);
  assert.ok(camp.roster[0].injuryMissionsRemaining >= 1);

  // Legacy campaign save without humanMetrics migrates safely with zero defaults
  const legacyMigrated = migrateCampaignState({
    day: 2,
    reputation: 90,
    roster: createInitialCampaignState().roster,
    completedMissions: {},
  });
  assert.equal(legacyMigrated.humanMetrics?.victimsRescued, 0);
  assert.equal(legacyMigrated.humanMetrics?.victimsLost, 0);
});

test('human 11: all 6 old and new missions hydrate diverse victim behaviors and valid operational conditions', () => {
  const observedBehaviors = new Set<string>();
  for (const mission of MISSIONS) {
    const state = createInitialMissionState(mission, 'playing');
    for (const ff of state.firefighters) {
      assert.equal(ff.operationalCondition, 'normal');
    }
    const victims = state.pois.filter((p) => p.kind === 'victim');
    assert.ok(victims.length >= 2, `${mission.config.id} should have at least 2 victims`);
    for (const v of victims) {
      assert.ok(v.behaviorState, `${v.id} should have a hydrated behaviorState`);
      assert.ok(v.clinicalCondition, `${v.id} should have a hydrated clinicalCondition`);
      observedBehaviors.add(v.behaviorState!);
    }
  }
  // Across the 6 missions, multiple distinct behavioral archetypes must appear (never all identical)
  assert.ok(observedBehaviors.size >= 4, `Expected >= 4 distinct victim behaviors across missions, got ${observedBehaviors.size}`);
});

test('human 12: firefighting, water/hose logistics, and movement mechanics remain fully preserved alongside human factors', () => {
  let state = createInitialMissionState(MISSION_CONDOMINIO_ACACIAS, 'playing');
  const hydrant = state.waterSystem.hydrants[0];
  state.firefighters[0].pos = { x: hydrant.pos.x, y: hydrant.pos.y };
  state.firefighters[0].ap = 4;

  // Connect hydrant (which auto-couples hose) + move + extinguish fire
  const conn = performConnectHydrant(state, 'ff_1', hydrant.pos);
  assert.equal(conn.ok, true);
  state = conn.state;
  assert.ok(getFirefighterHoseLine(state, 'ff_1'));

  // Find an open reachable adjacent tile from Marcos's position and extinguish fire with hose
  state.firefighters[0].ap = 4;
  const reachable = computeReachableTiles(state, state.firefighters[0]);
  const openStep = [...reachable.values()].find((r) => r.cost === 1)!;
  assert.ok(openStep, 'Expected at least one open adjacent tile');
  const targetTile = openStep.pos;
  state.tiles[targetTile.y][targetTile.x].fire = 2;
  const fight = performFightFire(state, 'ff_1', targetTile, 'hose');
  assert.equal(fight.ok, true);
  assert.equal(fight.state.tiles[targetTile.y][targetTile.x].fire, 0);
});

// --- UX/UI, CONTEXTUAL ADVISOR, PROGRESSIVE TUTORIAL & TRAINING CENTER TESTS ---

test('ux 1: progressive tutorial advances across all 12 steps strictly on fulfilled actions and explains failures', () => {
  let prog = createInitialTutorialProgress(true);
  assert.equal(prog.currentStepId, 'select_firefighter');
  assert.equal(TUTORIAL_STEPS.length, 12);

  // Failed action should explain why without advancing
  prog = evaluateTutorialEvent(prog, { kind: 'move', ok: false, reason: 'Sem PA suficientes.' });
  assert.equal(prog.currentStepId, 'select_firefighter');
  assert.equal(prog.lastFeedback, 'Sem PA suficientes.');

  // Fulfill all 12 steps in sequence
  const sequence: Parameters<typeof evaluateTutorialEvent>[1][] = [
    { kind: 'select_firefighter', ok: true },
    { kind: 'move', ok: true },
    { kind: 'extinguisher', ok: true },
    { kind: 'hose_line', ok: true },
    { kind: 'hydrant_connected', ok: true },
    { kind: 'isolate', ok: true },
    { kind: 'inspect_victim', ok: true },
    { kind: 'first_aid', ok: true },
    { kind: 'carry_or_escort', ok: true },
    { kind: 'end_turn', ok: true },
    { kind: 'mission_completed', ok: true },
    { kind: 'opened_station', ok: true },
  ];

  for (const evt of sequence) {
    prog = evaluateTutorialEvent(prog, evt);
  }

  assert.equal(prog.completedAll, true);
  assert.equal(prog.completedStepIds.length, 12);
  assert.equal(prog.currentStepId, null);
  assert.equal(prog.active, false);
});

test('ux 2: tutorial skip, resume without repeating completed steps, and restart work reliably', () => {
  let prog = createInitialTutorialProgress(true);
  prog = evaluateTutorialEvent(prog, { kind: 'select_firefighter', ok: true });
  prog = evaluateTutorialEvent(prog, { kind: 'move', ok: true });
  assert.equal(prog.currentStepId, 'use_extinguisher');

  // Skip hides tutorial while preserving completed milestones
  prog = skipTutorial(prog);
  assert.equal(prog.active, false);
  assert.equal(prog.skipped, true);
  assert.deepEqual(prog.completedStepIds, ['select_firefighter', 'move_and_ap']);

  // Resume picks up from the first incomplete step (never repeats completed steps!)
  prog = resumeTutorial(prog);
  assert.equal(prog.active, true);
  assert.equal(prog.skipped, false);
  assert.equal(prog.currentStepId, 'use_extinguisher');

  // Restart resets cleanly to step 1
  const fresh = restartTutorial();
  assert.equal(fresh.active, true);
  assert.equal(fresh.completedStepIds.length, 0);
  assert.equal(fresh.currentStepId, 'select_firefighter');
});

test('ux 3: contextual tutorial guidance reads live game state and never guides unavailable actions', () => {
  const state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');
  // Put tutorial on 'use_hose_line' while Beatriz (ff_4, APH — no hose!) is selected
  let prog = createInitialTutorialProgress(true);
  prog = evaluateTutorialEvent(prog, { kind: 'select_firefighter', ok: true });
  prog = evaluateTutorialEvent(prog, { kind: 'move', ok: true });
  prog = evaluateTutorialEvent(prog, { kind: 'extinguisher', ok: true });
  assert.equal(prog.currentStepId, 'use_hose_line');

  state.selectedFirefighterId = 'ff_4';
  const guidanceBeatriz = getContextualTutorialGuidance(prog, state);
  assert.ok(guidanceBeatriz);
  assert.ok(
    guidanceBeatriz!.unavailableReason?.includes('não porta mangueira'),
    'Should warn that Beatriz has no hose instead of pointing to a missing button',
  );
  assert.equal(guidanceBeatriz!.highlightTarget, 'squad');

  // When selected unit has 0 PA, guide redirects to another unit or End Turn
  state.selectedFirefighterId = 'ff_1';
  state.firefighters[0].ap = 0;
  const guidanceNoAp = getContextualTutorialGuidance(prog, state);
  assert.ok(guidanceNoAp?.unavailableReason?.includes('sem PA'));
});

test('ux 4: self-teaching situational prompts detect 0 PA, SCBA off in smoke, hose without supply, victim, hydrant, and doors', () => {
  const state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');
  const marcos = state.firefighters[0];

  // Scenario A: SCBA turned off inside smoke -> critical respiratory alert
  marcos.pos = { x: 3, y: 2 };
  state.tiles[2][3].smoke = 2;
  const scba = marcos.equipment.find((e) => e.kind === 'scba')!;
  scba.active = false;
  let prompts = buildSituationalPrompts(state);
  assert.ok(prompts.some((p) => p.id === 'scba_off_in_smoke' && p.severity === 'critical'));

  // Scenario B: Hose carried with 0 L water in ABT -> explains why hose cannot fire
  scba.active = true;
  state.waterSystem.truckWaterLiters = 0;
  prompts = buildSituationalPrompts(state);
  assert.ok(prompts.some((p) => p.id === 'hose_no_water'));

  // Scenario C: Adjacent to an unconnected hydrant -> recommends hydrant connection
  state.waterSystem.truckWaterLiters = 1500;
  const hyd = state.waterSystem.hydrants[0];
  marcos.pos = { x: hyd.pos.x, y: hyd.pos.y };
  prompts = buildSituationalPrompts(state);
  assert.ok(prompts.some((p) => p.id === 'hydrant_connect'));

  // Scenario D: 0 PA remaining -> guides player to switch firefighter or end turn
  marcos.ap = 0;
  prompts = buildSituationalPrompts(state);
  assert.ok(prompts.some((p) => p.id === 'no_ap'));
  assert.equal(getFirefighterTurnBadge(marcos).kind, 'done');
});

test('ux 5: evaluateFirefighterActions preserves all tactical actions with PA costs, disabled reasons, and hazard-drop detection', () => {
  const state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');
  const marcos = state.firefighters[0];
  const actions = evaluateFirefighterActions(state, marcos);
  const modes = new Set(actions.map((a) => a.mode));

  // Verify core actions remain accessible
  for (const required of ['move', 'hose_line', 'hose', 'extinguisher', 'protect', 'isolate', 'door', 'breach', 'inspect', 'first_aid', 'carry', 'trade', 'support'] as const) {
    assert.ok(modes.has(required), `Expected action ${required} to remain available`);
  }

  // Hose without line should be disabled with a clear human explanation
  const hoseAction = actions.find((a) => a.mode === 'hose')!;
  assert.equal(hoseAction.disabled, true);
  assert.ok(hoseAction.disabledReason && hoseAction.disabledReason.length > 5);

  // Hazard drop check detects dense smoke & active fire cleanly
  state.tiles[2][3].smoke = 2;
  assert.equal(isHazardousDropTile(state, { x: 3, y: 2 }), true);
  assert.equal(isHazardousDropTile(state, { x: 1, y: 4 }), false);
});

test('ux 6: Central de Treinamento provides all 11 factual modules synced with game constants', () => {
  assert.equal(TRAINING_MODULES.length, 11);
  for (const mod of TRAINING_MODULES) {
    assert.ok(mod.title.length > 0);
    assert.ok(mod.summary.length > 20);
    assert.ok(mod.howToUse.length >= 3, `Module ${mod.id} should have >= 3 usage entries`);
    assert.ok(mod.limitations.length >= 2, `Module ${mod.id} should document real limitations`);
  }
  const classMod = TRAINING_MODULES.find((m) => m.id === 'classes_especializacoes')!;
  assert.equal(classMod.howToUse.length, FIREFIGHTER_CLASS_LIST.length);
  const waterMod = TRAINING_MODULES.find((m) => m.id === 'mangueiras_hidrantes')!;
  assert.ok(waterMod.visualLegend.some((v) => v.badge.includes(String(WATER_CONFIG.truckInitialWaterLiters))));
});

// --- DESPACHO, PREPARAÇÃO, RECONHECIMENTO, RÁDIO E APOIOS EXTERNOS ---

test('ops 1: all 6 missions generate realistic CO-193 dispatch reports with unconfirmed details and preliminary beliefs', () => {
  for (const mission of MISSIONS) {
    const dispatch = getDispatchReportForMission(mission.config);
    assert.equal(dispatch.missionId, mission.config.id);
    assert.ok(dispatch.occurrenceType.length > 8);
    assert.ok(dispatch.address.length > 8);
    assert.ok(dispatch.callTime.includes(':'));
    assert.ok(dispatch.callerOrigin.length > 5);
    assert.ok(dispatch.callerStatement.length > 20);
    assert.ok(dispatch.preliminaryVictims.length > 10);
    assert.ok(dispatch.knownRisks.length >= 2);
    assert.ok(dispatch.dispatchedResources.length >= 2);
    assert.ok(dispatch.unconfirmedInfo.length >= 2);
    assert.ok(dispatch.preliminaryBeliefs.length >= 2);
    for (const belief of dispatch.preliminaryBeliefs) {
      assert.equal(belief.status, 'unconfirmed');
    }
  }
});

test('ops 2: preparation plan validates ABT locker stock, prevents impossible configs, and equips real extra tools', () => {
  const camp = createInitialCampaignState();
  const plan = createDefaultPreparationPlan(MISSION_RESIDENCIA_ALMEIDA.config, camp);

  // Default plan is valid
  const defaultVal = validatePreparationPlan(plan, MISSION_RESIDENCIA_ALMEIDA.config, camp);
  assert.equal(defaultVal.ok, true);
  assert.equal(defaultVal.errors.length, 0);

  // Block < 2 selected firefighters
  const tooFew = structuredClone(plan);
  tooFew.selectedRosterIds = ['ff_1'];
  assert.equal(validatePreparationPlan(tooFew, MISSION_RESIDENCIA_ALMEIDA.config, camp).ok, false);

  // Block KIA firefighter
  const campWithKia = structuredClone(camp);
  campWithKia.roster[0].kia = true;
  assert.equal(validatePreparationPlan(plan, MISSION_RESIDENCIA_ALMEIDA.config, campWithKia).ok, false);

  // Block over-allocating ABT locker stock (thermal_camera qty = 1)
  const overStock = structuredClone(plan);
  overStock.extraEquipmentByFf = {
    ff_1: 'thermal_camera',
    ff_3: 'thermal_camera',
  };
  const overStockVal = validatePreparationPlan(overStock, MISSION_RESIDENCIA_ALMEIDA.config, camp);
  assert.equal(overStockVal.ok, false);
  assert.ok(overStockVal.errors.some((e) => e.includes('Estoque') || e.includes('insuficiente')));

  // Block duplicate unique tool (Helena ff_2 already carries thermal_camera by class!)
  const dupTool = structuredClone(plan);
  dupTool.extraEquipmentByFf = { ff_2: 'thermal_camera' };
  const dupVal = validatePreparationPlan(dupTool, MISSION_RESIDENCIA_ALMEIDA.config, camp);
  assert.equal(dupVal.ok, false);

  // Block scenario-incompatible support ('energia' is not available on rural Sitio Boa Vista OC-06)
  const ruralPlan = createDefaultPreparationPlan(MISSION_SITIO_BOA_VISTA.config, camp);
  ruralPlan.preRequestedSupports = ['energia'];
  const ruralVal = validatePreparationPlan(ruralPlan, MISSION_SITIO_BOA_VISTA.config, camp);
  assert.equal(ruralVal.ok, false);

  // Valid custom plan: equip Marcos (ff_1) with thermal_camera and Rafael (ff_3) with gas_detector
  const customPlan = structuredClone(plan);
  customPlan.extraEquipmentByFf = {
    ff_1: 'thermal_camera',
    ff_3: 'gas_detector',
  };
  customPlan.preRequestedSupports = ['policia'];
  assert.equal(validatePreparationPlan(customPlan, MISSION_RESIDENCIA_ALMEIDA.config, camp).ok, true);

  const remaining = getRemainingAbtLocker(customPlan);
  const thermalSpec = ABT_LOCKER_INVENTORY.find((i) => i.kind === 'thermal_camera')!;
  assert.equal(remaining.thermal_camera, thermalSpec.quantity - 1);
  assert.equal(remaining.gas_detector, 0);

  // Apply to mission state: Marcos really gets a working thermal camera with charges, and Police is already en route!
  const state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing', camp, customPlan);
  const marcos = state.firefighters.find((f) => f.id === 'ff_1')!;
  const rafael = state.firefighters.find((f) => f.id === 'ff_3')!;
  assert.ok(marcos.equipment.some((e) => e.kind === 'thermal_camera' && (e.charges ?? 0) > 0));
  assert.ok(rafael.equipment.some((e) => e.kind === 'gas_detector'));
  assert.equal(state.operations?.supports.policia.status, 'en_route');
});

test('ops 3: progressive reconnaissance strictly obeys perception and automatically contradicts false dispatch beliefs', () => {
  let state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');
  assert.ok(state.operations);

  // At Turn 1 outside on the Safe Zone, hidden interior victims and gas hazard must NOT be discovered yet!
  const initialDiscoveries = state.operations!.recon.discoveries;
  assert.equal(
    initialDiscoveries.some((d) => d.category === 'victim'),
    false,
    'Interior victims must not be prematurely discovered from outside safe zone',
  );
  assert.equal(
    initialDiscoveries.some((d) => d.category === 'gas_hazard'),
    false,
    'Service-area hazard must not be discovered before perception reaches it',
  );
  // Belief 'res_all_out' starts unconfirmed
  assert.equal(
    state.operations!.recon.beliefs.find((b) => b.id === 'res_all_out')?.status,
    'unconfirmed',
  );

  // Move Helena near the child's room and scan thermally toward poi_victim_1
  const victim = state.pois.find((p) => p.id === 'poi_victim_1')!;
  state.firefighters[1].pos = { x: Math.max(0, victim.pos.x - 1), y: victim.pos.y };
  state.firefighters[1].ap = 4;
  const scan = performThermalScan(state, 'ff_2', victim.pos);
  assert.equal(scan.ok, true);
  state = scan.state;

  // Now victim discovery must be recorded AND the neighbor's false claim ('res_all_out') must be marked contradicted!
  assert.ok(
    state.operations!.recon.discoveries.some((d) => d.category === 'victim'),
    'Thermal perception of interior victim should register a recon discovery',
  );
  const beliefAfter = state.operations!.recon.beliefs.find((b) => b.id === 'res_all_out')!;
  assert.equal(beliefAfter.status, 'contradicted');
  assert.ok(beliefAfter.fieldNote && beliefAfter.fieldNote.length > 10);
});

test('ops 4: timed external supports never arrive instantly and apply concrete operational effects on arrival', () => {
  // 4A. Reforço de Bombeiros (ETA 2) + Concessionária de Energia (ETA 3) + Polícia (ETA 2) on OC-01
  let state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');

  // Make a victim panicked so Police calming effect is verifiable
  const victim = state.pois.find((p) => p.kind === 'victim')!;
  victim.behaviorState = 'panicked';
  // Energize a tile so Power Company de-energizing effect is verifiable
  state.tiles[2][6].electrified = true;

  const reqB = performRequestSupport(state, 'bombeiros');
  assert.equal(reqB.ok, true);
  state = reqB.state;
  assert.equal(state.operations!.supports.bombeiros.status, 'en_route');
  assert.equal(state.operations!.supports.bombeiros.etaTurnsRemaining, 2);
  assert.equal(state.firefighters.length, 4, 'Reinforcement must NOT arrive instantaneously');

  const reqE = performRequestSupport(state, 'energia');
  assert.equal(reqE.ok, true);
  state = reqE.state;
  assert.equal(state.operations!.supports.energia.etaTurnsRemaining, 3);

  const reqP = performRequestSupport(state, 'policia');
  assert.equal(reqP.ok, true);
  state = reqP.state;
  assert.equal(state.operations!.supports.policia.etaTurnsRemaining, 2);

  // Duplicate request while en_route must be rejected
  assert.equal(performRequestSupport(state, 'bombeiros').ok, false);

  // Turn 1 -> Turn 2: ETA decrements, none arrived yet
  state = endPlayerTurn(state);
  assert.equal(state.operations!.supports.bombeiros.etaTurnsRemaining, 1);
  assert.equal(state.operations!.supports.energia.etaTurnsRemaining, 2);
  assert.equal(state.firefighters.length, 4);

  // Turn 2 -> Turn 3: Bombeiros & Polícia arrive!
  state = endPlayerTurn(state);
  assert.equal(state.operations!.supports.bombeiros.status, 'on_scene');
  assert.equal(state.firefighters.length, 5, '5th firefighter must spawn on Bombeiros arrival');
  assert.equal(state.operations!.supports.policia.status, 'on_scene');
  assert.equal(state.operations!.policePerimeterActive, true);
  assert.notEqual(
    state.pois.find((p) => p.id === victim.id)!.behaviorState,
    'panicked',
    'Police arrival should calm panicked victims',
  );

  // Turn 3 -> Turn 4: Concessionária de Energia arrives and de-energizes electrical panels & floors!
  state = endPlayerTurn(state);
  assert.equal(state.operations!.supports.energia.status, 'on_scene');
  assert.equal(state.operations!.utilityPowerCutActive, true);
  assert.equal(state.tiles[2][6].electrified, false);
  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) {
      if (state.tiles[y][x].electricalPanel) {
        assert.equal(state.tiles[y][x].electricalShutoff, true);
      }
    }
  }

  // 4B. Caminhão-Pipa (ETA 3) refills ABT water & Ambulância (ETA 2) auto-stabilizes evacuated victims
  let state2 = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');
  state2.waterSystem.truckWaterLiters = 200;
  state2 = performRequestSupport(state2, 'caminhao_pipa').state;
  state2 = performRequestSupport(state2, 'ambulancia').state;

  // Advance 2 turns -> Ambulance arrives
  state2 = endPlayerTurn(state2);
  state2 = endPlayerTurn(state2);
  assert.equal(state2.operations!.supports.ambulancia.status, 'on_scene');
  assert.equal(state2.operations!.ambulanceActive, true);

  // Rescue an unstabilized victim to safe zone -> Ambulance immediately stabilizes them!
  const v2 = state2.pois.find((p) => p.kind === 'victim')!;
  v2.revealed = true;
  v2.stabilized = false;
  v2.bleeding = true;
  v2.pos = { x: 2, y: 5 };
  state2.firefighters[1].pos = { x: 2, y: 5 };
  state2.firefighters[1].ap = 4;
  state2 = performCarryOrDrop(state2, 'ff_2', { x: 2, y: 5 }).state;
  state2.firefighters[1].ap = 4;
  const rescueRes = performMove(state2, 'ff_2', { x: 1, y: 5 });
  assert.equal(rescueRes.ok, true);
  const rescuedV2 = rescueRes.state.pois.find((p) => p.id === v2.id)!;
  assert.equal(rescuedV2.rescued, true);
  assert.equal(rescuedV2.stabilized, true);
  assert.equal(rescuedV2.bleeding, false);

  // Advance 1 more turn -> Caminhão-Pipa arrives and refills ABT water (+1200L capped at max)
  state2 = endPlayerTurn(state2);
  assert.equal(state2.operations!.supports.caminhao_pipa.status, 'on_scene');
  assert.ok(state2.waterSystem.truckWaterLiters >= 1400);
});

test('ops 5: scripted witness/caller radio updates fire across turns without duplication and unread counter clears on read', () => {
  let state = createInitialMissionState(MISSION_PADARIA_CENTRAL, 'playing');
  const initialCount = state.operations!.radioMessages.length;
  assert.ok(initialCount >= 2);
  assert.ok(state.operations!.radioMessages.some((m) => m.unread));

  // Reading radio marks all messages read
  state = markAllRadioRead(state);
  assert.equal(state.operations!.radioMessages.filter((m) => m.unread).length, 0);

  // Advancing to Turn 2 triggers scripted witness radio update (unread!)
  state = endPlayerTurn(state);
  assert.ok(state.operations!.radioMessages.length > initialCount);
  assert.ok(state.operations!.radioMessages.some((m) => m.unread));

  // Verify no duplicate radio IDs after another turn
  state = endPlayerTurn(state);
  const ids = state.operations!.radioMessages.map((m) => m.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('ops 6: post-operation outcome includes complete traceability report of dispatch, preparation, recon, beliefs, supports, and decisions', () => {
  const camp = createInitialCampaignState();
  const plan = createDefaultPreparationPlan(MISSION_RESIDENCIA_ALMEIDA.config, camp);
  plan.extraEquipmentByFf = { ff_1: 'gas_detector' };
  plan.preRequestedSupports = ['ambulancia'];

  let state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing', camp, plan);

  // Trigger a discovery + belief contradiction + support arrival
  const victim = state.pois.find((p) => p.id === 'poi_victim_1')!;
  state.firefighters[1].pos = { x: Math.max(0, victim.pos.x - 1), y: victim.pos.y };
  state.firefighters[1].ap = 4;
  state = performThermalScan(state, 'ff_2', victim.pos).state;
  state = endPlayerTurn(state);
  state = endPlayerTurn(state); // Ambulance arrives

  // Clear fires & rescue all victims to trigger victory outcome
  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) state.tiles[y][x].fire = 0;
  }
  for (const poi of state.pois) {
    if (poi.kind === 'victim') {
      poi.rescued = true;
      poi.stabilized = true;
    }
  }

  state = evaluateMissionOutcome(state);
  assert.equal(state.phase, 'victory');
  const report = state.outcome?.traceabilityReport;
  assert.ok(report, 'Outcome must attach a traceabilityReport');
  assert.ok(report!.dispatchSummary.occurrenceType.length > 5);
  assert.equal(report!.preparation.crewSummary.length, 4);
  assert.ok(report!.preparation.extraEquipmentAssigned.some((e) => e.includes('Multigás')));
  assert.ok(report!.discoveries.length >= 1);
  assert.ok(report!.beliefsOutcome.some((b) => b.status === 'contradicted'));
  assert.ok(report!.supportsRequested.some((s) => s.name.includes('Ambulância') && s.status === 'on_scene'));
  assert.ok(report!.decisionsLog.length >= 2);
});

test('water 11: hose line reconnects reliably via ABT, firefighter self-tile, broken line click, or 1-click quick reconnect', () => {
  let state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');

  // Establish initial line from ABT truck
  state = performEstablishHoseLine(state, 'ff_1', 'truck', TRUCK_SOURCE_ID).state;
  const line = getFirefighterHoseLine(state, 'ff_1')!;
  assert.equal(line.status, 'connected');

  // Simulate disconnected line (e.g., closed door / overextended) while Marcos is back in range
  line.status = 'disconnected';
  line.statusReason = 'Passagem fechada interrompeu o traçado da linha de mangueira.';
  state.firefighters[0].ap = 4;

  // 1. Clicking firefighter's own cell in hose_line mode reconnects cleanly!
  const selfClickRes = performHoseLineAction(state, 'ff_1', state.firefighters[0].pos);
  assert.equal(selfClickRes.ok, true);
  assert.equal(getFirefighterHoseLine(selfClickRes.state, 'ff_1')?.status, 'connected');

  // 2. Damaged line reconnects via 1-click performReconnectBestHoseLine
  const dmgState = structuredClone(selfClickRes.state);
  getFirefighterHoseLine(dmgState, 'ff_1')!.status = 'damaged';
  dmgState.firefighters[0].ap = 4;
  const quickRes = performReconnectBestHoseLine(dmgState, 'ff_1');
  assert.equal(quickRes.ok, true);
  assert.equal(getFirefighterHoseLine(quickRes.state, 'ff_1')?.status, 'connected');

  // 3. Clicking safe-zone cell immediately beside ABT truck reconnects cleanly!
  const adjState = structuredClone(quickRes.state);
  getFirefighterHoseLine(adjState, 'ff_1')!.status = 'disconnected';
  adjState.firefighters[0].ap = 4;
  const tp = adjState.waterSystem.truckPos;
  const adjClickRes = performHoseLineAction(adjState, 'ff_1', { x: tp.x + 1, y: tp.y });
  assert.equal(adjClickRes.ok, true);
  assert.equal(getFirefighterHoseLine(adjClickRes.state, 'ff_1')?.status, 'connected');

  // 4. Out-of-range (> 8 cells) gives explicit diagnostic with distance
  const farState = structuredClone(adjClickRes.state);
  getFirefighterHoseLine(farState, 'ff_1')!.status = 'disconnected';
  farState.firefighters[0].pos = { x: 10, y: 7 };
  farState.firefighters[0].ap = 4;
  const farRes = performReconnectBestHoseLine(farState, 'ff_1');
  assert.equal(farRes.ok, false);
  assert.ok(farRes.message.includes('8') || farRes.message.includes('bloqueada'));
});

// =========================================================================
// FASE 1: SIMULAÇÃO INTEGRADA 2.0 — TESTES DE INTEGRAÇÃO E REGRESSÃO
// =========================================================================

test('sim2 1: fire spreads, generates dense smoke in enclosed room, and worsens exposed victim clinical state', () => {
  let state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');

  // Place a controlled victim in the enclosed living room next to active fire
  const victim = state.pois.find((p) => p.kind === 'victim')!;
  victim.pos = { x: 4, y: 2 };
  victim.revealed = true;
  victim.health = 72;
  victim.smokeExposure = 0;
  victim.heatExposure = 0;
  victim.behaviorState = 'incapacitated'; // stays in place so clinical progression is directly measurable
  victim.clinicalCondition = 'estavel';

  // Ensure living room (3,1) has intense fire and (4,2) starts clean with open path between them
  state.tiles[1][3].fire = 3;
  state.tiles[1][3].smoke = 2;
  state.tiles[2][3].fire = 2;
  state.tiles[2][3].smoke = 1;
  state.tiles[2][4].fire = 0;
  state.tiles[2][4].smoke = 0;

  const initialHealth = victim.health;
  const initialSmoke = state.tiles[2][4].smoke;

  // Advance 2 turns so fire/smoke evolve and hazard/victim pipeline runs on updated environment
  state = endPlayerTurn(state);
  state = endPlayerTurn(state);

  const afterTile = state.tiles[2][4];
  const afterVictim = state.pois.find((p) => p.id === victim.id)!;

  assert.ok(afterTile.smoke > initialSmoke, 'Active nearby fire must accumulate smoke onto the victim tile');
  assert.ok(
    (afterVictim.smokeExposure ?? 0) > 0 || afterVictim.health < initialHealth,
    'Victim exposed to newly generated smoke/heat must worsen clinically on the same turn cycle',
  );
  assert.ok(afterVictim.health < initialHealth, 'Victim condition must deteriorate under smoke/fire exposure');
});

test('sim2 2: ventilation clears smoke in fire-free room AND intensifies/feeds active fire in smoke-logged room', () => {
  // Part A: Fire-free smoke-logged room clears smoke reliably when exterior window is opened
  const baseA = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');
  // Clear all fires in living_room so we test pure smoke ventilation
  for (let y = 0; y < baseA.height; y++) {
    for (let x = 0; x < baseA.width; x++) {
      baseA.tiles[y][x].fire = 0;
      baseA.tiles[y][x].ember = false;
      baseA.tiles[y][x].smoke = 0;
    }
  }
  // Living room tiles (3,1) and (3,2) have smoke = 2
  baseA.tiles[1][3].smoke = 2;
  baseA.tiles[2][3].smoke = 2;

  // Close all exterior openings on living_room for the unvented control
  const unventedA = structuredClone(baseA);
  for (const edge of Object.values(unventedA.edges)) {
    if (edge.isExterior) {
      if (edge.kind === 'door') edge.doorState = 'closed';
      if (edge.kind === 'window') edge.windowState = 'closed';
    }
  }
  const ventedA = structuredClone(unventedA);
  const targetRoomId = ventedA.tiles[1][3].roomId;
  // Open exterior window on the same room containing (3,1)
  const extWindow = Object.values(ventedA.edges).find(
    (e) =>
      e.isExterior &&
      (e.kind === 'window' || e.kind === 'door') &&
      (ventedA.tiles[e.a.y][e.a.x].roomId === targetRoomId ||
        ventedA.tiles[e.b.y][e.b.x].roomId === targetRoomId),
  )!;
  assert.ok(extWindow, `Room ${targetRoomId} must have an exterior door/window for ventilation test`);
  if (extWindow.kind === 'window') extWindow.windowState = 'open';
  if (extWindow.kind === 'door') extWindow.doorState = 'open';

  const unventedAfterA = endPlayerTurn(unventedA);
  const ventedAfterA = endPlayerTurn(ventedA);

  assert.equal(unventedAfterA.tiles[1][3].smoke, 2, 'Unvented fire-free room retains trapped smoke');
  assert.ok(
    ventedAfterA.tiles[1][3].smoke < unventedAfterA.tiles[1][3].smoke,
    'Opening exterior ventilation in a fire-free room must actively dissipate smoke',
  );

  // Part B: Venting an enclosed smoke-logged room WITH active Nv.2 fire feeds oxygen and intensifies flames!
  let intensifiedCountVented = 0;
  let intensifiedCountClosed = 0;
  let surgeObserved = false;

  for (let seedOffset = 0; seedOffset < 12; seedOffset++) {
    const closedB = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');
    closedB.rngState = 1000 + seedOffset * 97;
    for (let y = 0; y < closedB.height; y++) {
      for (let x = 0; x < closedB.width; x++) {
        closedB.tiles[y][x].fire = 0;
        closedB.tiles[y][x].ember = false;
        closedB.tiles[y][x].smoke = 0;
      }
    }
    for (const edge of Object.values(closedB.edges)) {
      if (edge.isExterior) {
        if (edge.kind === 'door') edge.doorState = 'closed';
        if (edge.kind === 'window') edge.windowState = 'closed';
      }
    }
    closedB.tiles[1][3].fire = 2;
    closedB.tiles[1][3].smoke = 3;
    closedB.tiles[1][3].combustible = 'high';

    const ventedB = structuredClone(closedB);
    const vEdge = ventedB.edges[extWindow.key];
    if (vEdge.kind === 'window') vEdge.windowState = 'open';
    if (vEdge.kind === 'door') vEdge.doorState = 'open';

    const closedRes = endPlayerTurn(closedB);
    const ventedRes = endPlayerTurn(ventedB);

    if (closedRes.tiles[1][3].fire >= 3) intensifiedCountClosed += 1;
    if (ventedRes.tiles[1][3].fire >= 3) intensifiedCountVented += 1;
    if (ventedRes.lastTurnEvents.some((e) => e.kind === 'ventilation_surge')) {
      surgeObserved = true;
    }
  }

  assert.ok(
    intensifiedCountVented > intensifiedCountClosed,
    `Venting an active smoke-logged fire must intensify flames more often (${intensifiedCountVented} vs ${intensifiedCountClosed})`,
  );
  assert.equal(surgeObserved, true, 'Venting an active smoke-logged fire must be able to trigger ventilation_surge event');
});

test('sim2 3: hose attack consumes water, extinguishes & cools area, suppresses reignition, and wastes zero water on invalid target', () => {
  let state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');
  state = performPositionTruck(state, { x: 0, y: 5 }).state;
  state.firefighters[0].pos = { x: 3, y: 2 };
  const conn = performEstablishHoseLine(state, 'ff_1', 'truck', TRUCK_SOURCE_ID);
  assert.equal(conn.ok, true);
  state = conn.state;
  state.firefighters[0].ap = 4;

  // 1. Invalid target (no fire, no ember) must fail and consume ZERO water
  state.tiles[2][4].fire = 0;
  state.tiles[2][4].ember = false;
  const waterBeforeFail = state.waterSystem.truckWaterLiters;
  const failAttack = performFightFire(state, 'ff_1', { x: 4, y: 2 }, 'hose');
  assert.equal(failAttack.ok, false);
  assert.equal(failAttack.state.waterSystem.truckWaterLiters, waterBeforeFail);

  // 2. Valid hose attack extinguishes fire, consumes exact configured liters, and cools/stabilizes the tile
  state.tiles[1][3].fire = 2;
  state.tiles[1][3].ember = false;
  const hit = performFightFire(state, 'ff_1', { x: 3, y: 1 }, 'hose');
  assert.equal(hit.ok, true);
  state = hit.state;
  assert.equal(
    state.waterSystem.truckWaterLiters,
    waterBeforeFail - WATER_CONFIG.hoseAttackWaterLiters,
    'Successful hose attack must consume exact configured water volume',
  );
  assert.equal(state.tiles[1][3].fire, 0);
  assert.equal(state.tiles[1][3].ember, false);
  assert.equal(state.tiles[1][3].cooledTurns, 2, 'Hose extinguishment must cool & stabilize area for 2 turns');

  // 3. Isolate tile (3,1) from adjacent roaring stove to test pure cooling suppression of residual ember reignition!
  state.tiles[1][2].fire = 0;
  state.tiles[2][2].fire = 0;
  state.tiles[1][3].ember = true;
  state = endPlayerTurn(state);
  assert.equal(state.tiles[1][3].fire, 0, 'Cooled tile must suppress ember reignition');
  assert.equal(state.tiles[1][3].ember, false, 'Cooled tile must neutralize residual ember');
  assert.equal(state.tiles[1][3].cooledTurns, 1, 'Cooling duration must decrement by 1 per turn');
});

test('sim2 4: local collapse & wall failure block routes, sever crossing hose lines, trap victims, and recover after technical breach', () => {
  let state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');

  // Connect Marcos's hose through (2,5) -> (3,5) -> (4,5) -> (5,5)
  state.firefighters[0].pos = { x: 5, y: 5 };
  state = performEstablishHoseLine(state, 'ff_1', 'truck', TRUCK_SOURCE_ID).state;
  const lineBefore = getFirefighterHoseLine(state, 'ff_1')!;
  assert.equal(lineBefore.status, 'connected');
  assert.ok(lineBefore.path.length >= 4);

  // Pick an intermediate tile on the hose path where a collapse happens
  const collapseTilePos = lineBefore.path[Math.floor(lineBefore.path.length / 2)];
  const victim = state.pois.find((p) => p.kind === 'victim')!;
  victim.pos = { ...collapseTilePos };
  victim.revealed = true;
  victim.trappedInRubble = false;
  victim.behaviorState = 'cooperative';
  victim.health = 85;

  // Trigger a guaranteed local collapse via fireStep event into hazardStep + waterStep
  state.tiles[collapseTilePos.y][collapseTilePos.x].rubble = true;
  const collapseEvent = {
    id: 'test_collapse_1',
    kind: 'rubble_fall' as const,
    pos: { ...collapseTilePos },
    label: 'Desabamento local',
    detail: 'Teto cedeu gerando escombros.',
    severity: 'critical' as const,
  };

  // Hazard resolution on collapse traps and injures the victim directly on that tile
  const hz = simulateHazardsTurn(state, [collapseEvent]);
  const trappedVictim = hz.state.pois.find((p) => p.id === victim.id)!;
  assert.equal(trappedVictim.trappedInRubble, true, 'Collapse on victim tile must trap victim in rubble');
  assert.equal(trappedVictim.behaviorState, 'trapped');
  assert.ok(trappedVictim.health < 85, 'Collapse must inflict immediate trauma on victim');

  // Water resolution detects rubble along the hose path and damages the line!
  const ws = simulateWaterSystemTurn(hz.state);
  const lineAfter = getFirefighterHoseLine(ws.state, 'ff_1')!;
  assert.equal(lineAfter.status, 'damaged', 'Rubble collapse along hose path must damage the hose line');
  assert.ok(ws.events.some((e) => e.kind === 'hose_damaged'));

  // Movement reachability cannot step onto the collapsed rubble tile
  const reachFf = ws.state.firefighters[2];
  reachFf.pos = { x: collapseTilePos.x - 1, y: collapseTilePos.y };
  reachFf.ap = 4;
  const reachable = computeReachableTiles(ws.state, reachFf);
  assert.equal(
    reachable.has(`${collapseTilePos.x},${collapseTilePos.y}`),
    false,
    'Collapsed rubble tile must block movement route until cleared',
  );

  // Technical extrication/breach frees victim & clears rubble, restoring the route!
  const breachRes = performBreach(ws.state, reachFf.id, collapseTilePos);
  assert.equal(breachRes.ok, true);
  assert.equal(breachRes.state.tiles[collapseTilePos.y][collapseTilePos.x].rubble, false);
  assert.equal(breachRes.state.pois.find((p) => p.id === victim.id)!.trappedInRubble, false);
  const reachableAfterClear = computeReachableTiles(breachRes.state, {
    ...reachFf,
    ap: 4,
  });
  assert.equal(
    reachableAfterClear.has(`${collapseTilePos.x},${collapseTilePos.y}`),
    true,
    'Clearing collapse rubble must restore route accessibility',
  );
});

test('sim2 5: firefighter exposed to smoke with active EPR consumes air without lung injury vs unprotected firefighter takes damage', () => {
  let state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');

  // Clear all fires/gas so we isolate pure dense smoke exposure
  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) {
      state.tiles[y][x].fire = 0;
      state.tiles[y][x].ember = false;
      state.tiles[y][x].gas = 0;
      state.tiles[y][x].smoke = 0;
    }
  }

  // Place ff_1 (active EPR) and ff_2 (EPR off) in identical smoke=2 tiles inside the hallway
  state.tiles[5][4].smoke = 2;
  state.tiles[5][5].smoke = 2;
  state.firefighters[0].pos = { x: 4, y: 5 };
  state.firefighters[0].health = 100;
  state.firefighters[0].air = 100;
  state.firefighters[0].exhaustion = 0;
  state.firefighters[0].equipment.find((e) => e.kind === 'scba')!.active = true;

  state.firefighters[1].pos = { x: 5, y: 5 };
  state.firefighters[1].health = 100;
  state.firefighters[1].air = 100;
  state.firefighters[1].exhaustion = 0;
  state.firefighters[1].equipment.find((e) => e.kind === 'scba')!.active = false;

  const after = simulateHazardsTurn(state).state;
  const protectedFf = after.firefighters[0];
  const exposedFf = after.firefighters[1];

  assert.equal(protectedFf.health, 100, 'Firefighter with active EPR must not lose health to smoke=2');
  assert.ok(protectedFf.air < 100, 'Firefighter with active EPR must consume air reserve in smoke');
  assert.ok(exposedFf.health < 100, 'Firefighter without EPR in smoke must take respiratory damage');
  assert.ok(exposedFf.exhaustion > 0, 'Firefighter without EPR in smoke must gain exhaustion');
  assert.ok((exposedFf.smokeExposure ?? 0) > (protectedFf.smokeExposure ?? 0));
});

test('sim2 6: external support ETA decrements strictly by 1 per turn and arrives on the exact expected turn (no double-tick)', () => {
  let state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');

  // Energia has ETA = 3 turns; Bombeiros on Turn 1 has ETA = 2 turns
  state = performRequestSupport(state, 'energia').state;
  state = performRequestSupport(state, 'bombeiros').state;

  assert.equal(state.operations!.supports.energia.etaTurnsRemaining, 3);
  assert.equal(state.operations!.supports.bombeiros.etaTurnsRemaining, 2);

  // End Turn 1 -> Turn 2: ETA must drop by EXACTLY 1 (3->2, 2->1)
  state = endPlayerTurn(state);
  assert.equal(state.turn, 2);
  assert.equal(state.operations!.supports.energia.status, 'en_route');
  assert.equal(state.operations!.supports.energia.etaTurnsRemaining, 2);
  assert.equal(state.operations!.supports.bombeiros.status, 'en_route');
  assert.equal(state.operations!.supports.bombeiros.etaTurnsRemaining, 1);
  assert.equal(state.firefighters.length, 4);

  // End Turn 2 -> Turn 3: Bombeiros arrives (1->0), Energia still en_route (2->1)
  state = endPlayerTurn(state);
  assert.equal(state.turn, 3);
  assert.equal(state.operations!.supports.bombeiros.status, 'on_scene');
  assert.equal(state.operations!.supports.bombeiros.arrivedTurn, 3);
  assert.equal(state.firefighters.length, 5);
  assert.equal(state.operations!.supports.energia.status, 'en_route');
  assert.equal(state.operations!.supports.energia.etaTurnsRemaining, 1);

  // End Turn 3 -> Turn 4: Energia arrives on exact expected turn (1->0)
  state = endPlayerTurn(state);
  assert.equal(state.turn, 4);
  assert.equal(state.operations!.supports.energia.status, 'on_scene');
  assert.equal(state.operations!.supports.energia.arrivedTurn, 4);
  assert.equal(state.operations!.utilityPowerCutActive, true);
});

test('sim2 7: regression for duplicate advanceOperationsTurn — ambulance recovery and water tanker refill apply strictly ONCE per turn', () => {
  let state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');

  // Clear all fires/smoke so firefighter stays cleanly in Safe Zone with no environmental interference
  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) {
      state.tiles[y][x].fire = 0;
      state.tiles[y][x].ember = false;
      state.tiles[y][x].smoke = 0;
    }
  }

  // Request Ambulance (ETA 2) and Water Tanker (ETA 3)
  state = performRequestSupport(state, 'ambulancia').state;
  state = performRequestSupport(state, 'caminhao_pipa').state;

  // Empty ABT truck & mark Marcos's truck hose line as 'no_water' to verify tanker restores it
  state = performEstablishHoseLine(state, 'ff_1', 'truck', TRUCK_SOURCE_ID).state;
  state.waterSystem.truckWaterLiters = 0;
  getFirefighterHoseLine(state, 'ff_1')!.status = 'no_water';

  // Turn 1 -> 2 (both en_route)
  state = endPlayerTurn(state);
  assert.equal(state.operations!.supports.ambulancia.etaTurnsRemaining, 1);
  assert.equal(state.operations!.supports.caminhao_pipa.etaTurnsRemaining, 2);

  // Set Marcos's health & exhaustion right before Ambulance arrives on Turn 3
  state.firefighters[0].pos = { x: 1, y: 4 }; // Safe Zone
  state.firefighters[0].health = 60;
  state.firefighters[0].exhaustion = 50;
  state.firefighters[0].heat = 0;

  // Turn 2 -> 3: Ambulance arrives and applies ongoing safe-zone recovery ONCE (+10 HP, -15 exhaustion on top of safe-zone -20 exhaustion)
  state = endPlayerTurn(state);
  assert.equal(state.operations!.supports.ambulancia.status, 'on_scene');
  assert.equal(
    state.firefighters[0].health,
    70,
    'Ambulance must heal strictly +10 HP per turn (not +20 from double-advance)',
  );
  assert.equal(
    state.firefighters[0].exhaustion,
    15,
    'Safe zone (-20) + Ambulance (-15) must reduce exhaustion from 50 to exactly 15 (not 0)',
  );

  // Turn 3 -> 4: Caminhão-Pipa arrives! Transfers strictly +1200 L once (0 -> 1200 L) and arms 2 FOLLOWING reserve turns (NOT burned on arrival turn!)
  state.waterSystem.truckWaterLiters = 0;
  state = endPlayerTurn(state);
  assert.equal(state.operations!.supports.caminhao_pipa.status, 'on_scene');
  assert.equal(
    state.waterSystem.truckWaterLiters,
    1200,
    'Tanker arrival must transfer +1200 L without burning a subsequent +300 L tick on the same turn',
  );
  assert.equal(
    state.operations!.tankerReserveTurns,
    2,
    'Tanker must preserve both auxiliary reserve turns for the 2 turns following arrival',
  );
  assert.equal(
    getFirefighterHoseLine(state, 'ff_1')!.status,
    'connected',
    'Tanker refill must restore no_water ABT hose lines back to connected',
  );

  // Drain ABT to 500 L and advance 2 turns -> each following turn adds strictly +300 L (500 -> 800 -> 1100)
  state.waterSystem.truckWaterLiters = 500;
  state = endPlayerTurn(state);
  assert.equal(
    state.waterSystem.truckWaterLiters,
    800,
    'Tanker auxiliary reserve turn 1 must refill strictly +300 L (500 -> 800)',
  );
  assert.equal(state.operations!.tankerReserveTurns, 1);

  state = endPlayerTurn(state);
  assert.equal(
    state.waterSystem.truckWaterLiters,
    1100,
    'Tanker auxiliary reserve turn 2 must refill strictly +300 L (800 -> 1100)',
  );
  assert.equal(state.operations!.tankerReserveTurns, 0);

  // One more turn after reserve expires adds 0 L
  state = endPlayerTurn(state);
  assert.equal(state.waterSystem.truckWaterLiters, 1100);
});

test('sim2 8: emergent environmental & operational events record in scenario history and radio without duplication', () => {
  let state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');

  // Set up deterministic gas explosion in utility room (gas + active fire on same tile!)
  state.tiles[6][7].gas = 2;
  state.tiles[6][7].fire = 1;

  state = endPlayerTurn(state);

  assert.ok(
    state.lastTurnEvents.some((e) => e.kind === 'gas_explosion'),
    'Gas + fire on same tile must deterministically produce gas_explosion event',
  );
  const scenarioLogs = state.operations!.scenarioChanges;
  assert.ok(
    scenarioLogs.some((line) => line.includes('EXPLOSÃO DE GÁS')),
    'Critical environmental change must be recorded in scenarioChanges',
  );
  // Scenario changes must have zero duplicate strings
  assert.equal(new Set(scenarioLogs).size, scenarioLogs.length, 'scenarioChanges must contain no duplicates');

  // Radio messages must have unique IDs and zero duplicate (turn, sender, text) entries
  const radio = state.operations!.radioMessages;
  const radioIds = radio.map((m) => m.id);
  assert.equal(new Set(radioIds).size, radioIds.length, 'Radio message IDs must be strictly unique');
  const radioSignatures = radio.map((m) => `${m.turn}|${m.sender}|${m.text}`);
  assert.equal(
    new Set(radioSignatures).size,
    radioSignatures.length,
    'Radio must never contain duplicate messages for the same turn/channel/text',
  );
  assert.ok(
    radio.some((m) => m.sender === 'cenario' && m.text.includes('gás')),
    'Gas explosion must be relayed cleanly via radio channel cenario',
  );
});

test('sim2 9: integrated simulation is strictly deterministic for identical initial state and actions', () => {
  const runScenario = () => {
    let s = createInitialMissionState(MISSION_PADARIA_CENTRAL, 'playing');
    s = performRequestSupport(s, 'ambulancia').state;
    s = performRequestSupport(s, 'caminhao_pipa').state;
    s = performEstablishHoseLine(s, 'ff_1', 'truck', TRUCK_SOURCE_ID).state;
    s = endPlayerTurn(s);
    s = endPlayerTurn(s);
    s = endPlayerTurn(s);
    return s;
  };

  const runA = runScenario();
  const runB = runScenario();

  assert.equal(JSON.stringify(runA), JSON.stringify(runB), 'Identical inputs must produce byte-identical simulation state');
});

/* =========================================================================
   FASE 2: COMANDO OPERACIONAL, ORDENS, PRIORIDADES E CONSCIÊNCIA SITUACIONAL
   ========================================================================= */

test('cmd 1: operational orders strictly obey AP, equipment, water supply, obstacles, and incapacitated rules', () => {
  let state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');
  // Verify all 10 required order kinds exist
  assert.equal(ORDER_KIND_LIST.length, 10);

  // 1. Firefighter without hose (ff_2 Helena, Busca/Resgate) CANNOT be issued 'montar_linha'
  const badHoseOrder = issueOperationalOrder(state, {
    kind: 'montar_linha',
    scope: 'individual',
    assigneeId: 'ff_2',
  });
  assert.equal(badHoseOrder.ok, false, 'Must reject montar_linha for firefighter without hose');

  // 2. Incapacitated firefighter cannot receive orders
  const downState = structuredClone(state);
  downState.firefighters[0].status = 'incapacitated';
  const badDownOrder = issueOperationalOrder(downState, {
    kind: 'avancar',
    scope: 'individual',
    assigneeId: 'ff_1',
    targetPos: { x: 2, y: 5 },
  });
  assert.equal(badDownOrder.ok, false, 'Incapacitated firefighter must not accept orders');

  // 3. Valid order 'montar_linha' for Marcos (ff_1, has hose) executes 1 real step, spends 1 PA, and completes!
  const hoseOrderRes = issueOperationalOrder(state, {
    kind: 'montar_linha',
    scope: 'individual',
    assigneeId: 'ff_1',
  });
  assert.equal(hoseOrderRes.ok, true);
  state = hoseOrderRes.state;
  const orderId = state.operations!.command!.orders[0].id;
  const apBefore = state.firefighters[0].ap;

  const execRes = executeOperationalOrderStep(state, orderId);
  assert.equal(execRes.ok, true, `Expected hose line setup to succeed: ${execRes.message}`);
  state = execRes.state;
  assert.equal(state.firefighters[0].ap, apBefore - 1, 'Order step must spend real AP');
  assert.equal(getFirefighterHoseLine(state, 'ff_1')?.status, 'connected', 'Real hose line must be connected');
  assert.equal(
    state.operations!.command!.orders.find((o) => o.id === orderId)?.status,
    'completed',
    'Order must transition automatically to completed once real condition is met',
  );

  // 4. Attempting to execute an order when firefighter has 0 PA must FAIL and mark order blocked (never bypass AP!)
  state.firefighters[0].ap = 0;
  const zeroApOrder = issueOperationalOrder(state, {
    kind: 'avancar',
    scope: 'individual',
    assigneeId: 'ff_1',
    targetPos: { x: 2, y: 5 },
  });
  assert.equal(zeroApOrder.ok, true);
  state = zeroApOrder.state;
  const moveOrdId = state.operations!.command!.orders[0].id;
  const blockedRes = executeOperationalOrderStep(state, moveOrdId);
  assert.equal(blockedRes.ok, false, 'Executing order with 0 PA must fail');
  assert.equal(
    blockedRes.state.operations!.command!.orders.find((o) => o.id === moveOrdId)?.status,
    'blocked',
    'Failed step must mark order blocked with real reason',
  );
});

test('cmd 2: collective orders (Alfa/Bravo/All), modification, and cancellation work cleanly with radio & timeline', () => {
  let state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');

  // Issue collective order to Equipe Alfa (ff_1 + ff_2)
  const colRes = issueOperationalOrder(state, {
    kind: 'avancar',
    scope: 'alfa',
    targetPos: { x: 2, y: 5 },
  });
  assert.equal(colRes.ok, true);
  state = colRes.state;

  const alfaOrders = state.operations!.command!.orders.filter((o) => o.scope === 'alfa');
  assert.equal(alfaOrders.length, 2, 'Collective order to Equipe Alfa must assign both Alfa firefighters');
  assert.ok(alfaOrders[0].groupId && alfaOrders[0].groupId === alfaOrders[1].groupId);

  // Modify first order when situation changes -> switch to 'aguardar'
  const modRes = updateOperationalOrder(state, alfaOrders[0].id, { kind: 'aguardar' });
  assert.equal(modRes.ok, true);
  state = modRes.state;
  assert.equal(
    state.operations!.command!.orders.find((o) => o.id === alfaOrders[0].id)?.kind,
    'aguardar',
  );

  // Cancel second order cleanly
  const cancelRes = cancelOperationalOrder(state, alfaOrders[1].id);
  assert.equal(cancelRes.ok, true);
  state = cancelRes.state;
  assert.equal(
    state.operations!.command!.orders.find((o) => o.id === alfaOrders[1].id)?.status,
    'cancelled',
  );

  // Timeline must record order issuance
  assert.ok(
    state.operations!.command!.timeline.some((t) => t.category === 'ordem_iniciada'),
    'Timeline must capture issued operational orders',
  );
});

test('cmd 3: contextual operational radio reflects REAL simulation events (hose ready, victim found, heat, rubble, low air, neighbor fire) with zero duplicates', () => {
  let state = createInitialMissionState(MISSION_PADARIA_CENTRAL, 'playing');

  // 1. Establishing hose line produces contextual crew radio "Linha pressurizada e pronta"
  const hoseRes = performEstablishHoseLine(state, 'ff_1', 'truck', TRUCK_SOURCE_ID);
  assert.equal(hoseRes.ok, true);
  state = hoseRes.state;
  assert.ok(
    state.operations!.radioMessages.some((m) => m.text.includes('Linha pressurizada e pronta')),
    'Pressurized hose line must emit contextual radio callout',
  );

  // 2. Discovering a victim produces contextual radio "Comandante, encontramos uma vítima em ..."
  const victim = state.pois.find((p) => p.kind === 'victim')!;
  victim.revealed = false;
  state.firefighters[1].pos = { x: victim.pos.x - 1, y: victim.pos.y };
  state.firefighters[1].ap = 4;
  // Ensure open passage between ff_2 and victim
  const edgeBetween = state.edges[edgeKey(state.firefighters[1].pos, victim.pos)];
  if (edgeBetween) edgeBetween.kind = 'open';
  const inspRes = performInspect(state, 'ff_2', victim.pos);
  assert.equal(inspRes.ok, true);
  state = inspRes.state;
  assert.ok(
    state.operations!.radioMessages.some((m) => m.text.includes('encontramos uma vítima')),
    'Revealing victim must trigger contextual crew radio call',
  );

  // 3. Real turn events (rubble collapse, neighbor spread, low EPR air, high heat) emit exact contextual radio calls without duplicates
  state.firefighters[0].pos = { x: 4, y: 4 };
  state.firefighters[0].air = 22;
  state.firefighters[0].heat = 78;
  const syntheticRealEvents = [
    {
      id: 'ev_rub',
      kind: 'rubble_fall' as const,
      pos: { x: 5, y: 4 },
      label: 'Desabamento',
      detail: 'Viga cedeu no corredor.',
      severity: 'critical' as const,
    },
    {
      id: 'ev_nbr',
      kind: 'neighbor_spread' as const,
      pos: { x: 9, y: 4 },
      label: 'Imóvel Vizinho',
      detail: 'Chamas atingiram a divisa leste.',
      severity: 'critical' as const,
    },
  ];
  state = syncCommandAfterTurn(state, syntheticRealEvents);
  // Run a second time on same turn to verify strict deduplication!
  state = syncCommandAfterTurn(state, syntheticRealEvents);

  const texts = state.operations!.radioMessages.map((m) => m.text);
  assert.ok(texts.some((t) => t.includes('Acesso bloqueado por desabamento')));
  assert.ok(texts.some((t) => t.includes('Fogo avançando para o imóvel vizinho')));
  assert.ok(texts.some((t) => t.includes('Reserva de ar baixa')));
  assert.ok(texts.some((t) => t.includes('Temperatura muito elevada neste ambiente')));

  const sigs = state.operations!.radioMessages.map((m) => `${m.turn}|${m.sender}|${m.text}`);
  assert.equal(new Set(sigs).size, sigs.length, 'Contextual radio must never duplicate messages');
});

test('cmd 4: incomplete information strictly classifies 5 epistemic states and never leaks unperceived rooms or hidden victims', () => {
  let state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');

  // At Turn 1 outside on the street: deep interior rooms & hidden victims are unperceived
  const initialSnap = buildSituationalAwarenessSnapshot(state);
  assert.ok(initialSnap.suspeita.length > 0, 'Unconfirmed dispatch claims must appear under suspeita');
  assert.ok(initialSnap.nao_investigada.length > 0, 'Unexplored interior rooms must appear under nao_investigada');
  assert.equal(
    initialSnap.observada.some((i) => i.category === 'vitima'),
    false,
    'Hidden unrevealed victims must NEVER leak into observada',
  );
  assert.equal(
    initialSnap.relatada.some((i) => i.category === 'vitima'),
    false,
    'Hidden unrevealed victims must NEVER leak into relatada',
  );

  // Tile certainty check on unexplored interior tile vs visible street tile
  assert.equal(getTileCertainty(state, state.firefighters[0].pos), 'observada');
  const unexploredInterior = { x: 8, y: 6 };
  state.tiles[unexploredInterior.y][unexploredInterior.x].visible = false;
  state.tiles[unexploredInterior.y][unexploredInterior.x].explored = false;
  state.tiles[unexploredInterior.y][unexploredInterior.x].thermalRevealed = false;
  assert.equal(getTileCertainty(state, unexploredInterior), 'nao_investigada');

  // After thermal scan (without direct LOS), tile/victim becomes 'relatada' (NOT observada!)
  state.tiles[unexploredInterior.y][unexploredInterior.x].thermalRevealed = true;
  assert.equal(getTileCertainty(state, unexploredInterior), 'relatada');

  const hiddenVictim = state.pois.find((p) => p.kind === 'victim')!;
  hiddenVictim.thermalIdentified = true;
  hiddenVictim.revealed = false;
  const afterThermalSnap = buildSituationalAwarenessSnapshot(state);
  assert.ok(
    afterThermalSnap.relatada.some((i) => i.category === 'vitima'),
    'Thermally detected victim must classify as relatada (reported via thermal camera)',
  );
});

test('cmd 5: operational timeline records chronological real milestones without duplicates or contradictions', () => {
  let state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');

  // Initial arrival recorded
  assert.ok(
    state.operations!.command!.timeline.some((e) => e.category === 'chegada'),
    'Initial crew arrival must be recorded in timeline',
  );

  // Request support -> logged
  state = performRequestSupport(state, 'ambulancia').state;
  assert.ok(
    state.operations!.command!.timeline.some((e) => e.category === 'reforco' && e.title.includes('solicitado')),
  );

  // Issue & complete order -> logged
  state = issueOperationalOrder(state, {
    kind: 'montar_linha',
    scope: 'individual',
    assigneeId: 'ff_1',
  }).state;
  const ordId = state.operations!.command!.orders[0].id;
  state = executeOperationalOrderStep(state, ordId).state;

  // Advance 2 turns so ambulance arrives
  state = endPlayerTurn(state);
  state = endPlayerTurn(state);

  const timeline = state.operations!.command!.timeline;
  assert.ok(timeline.some((e) => e.category === 'ordem_iniciada'));
  assert.ok(timeline.some((e) => e.category === 'ordem_concluida'));
  assert.ok(timeline.some((e) => e.category === 'reforco' && e.title.includes('no local')));

  // Chronological order (non-decreasing turn) and strictly unique dedupeKeys
  for (let i = 1; i < timeline.length; i++) {
    assert.ok(
      timeline[i].turn >= timeline[i - 1].turn,
      `Timeline must be chronologically ordered (${timeline[i - 1].turn} <= ${timeline[i].turn})`,
    );
  }
  const dedupeKeys = timeline.map((t) => t.dedupeKey);
  assert.equal(new Set(dedupeKeys).size, dedupeKeys.length, 'Timeline must never duplicate milestones');
});

test('cmd 6: operational priorities reorganize recommended orders and drive qualitative command coherence evaluation', () => {
  let state = createInitialMissionState(MISSION_PADARIA_CENTRAL, 'playing');

  // Switch priorities to Neighbor Protection + Hazard Control
  const prioRes = setOperationalPriorities(state, ['protecao_vizinhos', 'controle_riscos']);
  assert.equal(prioRes.ok, true);
  state = prioRes.state;

  const ranked = getPriorityRankedOrderKinds(state.operations!.command!.priorities);
  assert.equal(
    ranked[0],
    'proteger_exposicao',
    'When protecao_vizinhos is 1st priority, proteger_exposicao must be ranked first',
  );

  const summary = getCommandCenterSummary(state);
  assert.deepEqual(summary.priorities, ['protecao_vizinhos', 'controle_riscos']);

  // If neighbor IS damaged, priority 'protecao_vizinhos' must evaluate as 'comprometida'
  state.neighborDamaged = true;
  const evalDamaged = buildPostOperationCommandEvaluation(state, 'victory', 'Fogo extinto.');
  const nbrEval = evalDamaged.priorityEvaluations.find((p) => p.priorityId === 'protecao_vizinhos')!;
  assert.equal(nbrEval.outcome, 'comprometida');

  // If neighbor is preserved, priority 'protecao_vizinhos' evaluates as 'atendida'
  state.neighborDamaged = false;
  const evalPreserved = buildPostOperationCommandEvaluation(state, 'victory', 'Fogo extinto.');
  const nbrEvalOk = evalPreserved.priorityEvaluations.find((p) => p.priorityId === 'protecao_vizinhos')!;
  assert.equal(nbrEvalOk.outcome, 'atendida');
});

test('cmd 7: post-operation command evaluation accurately reports victims, injuries, damage, neighbor, resources, duration, objectives, and qualitative verdict', () => {
  let state = createInitialMissionState(MISSION_PADARIA_CENTRAL, 'playing');

  // Issue and complete a hose order, consume water, isolate a hazard, rescue all victims & extinguish all fires
  state = setOperationalPriorities(state, ['salvamento_vitimas', 'protecao_vizinhos', 'protecao_equipe']).state;
  state = issueOperationalOrder(state, {
    kind: 'montar_linha',
    scope: 'individual',
    assigneeId: 'ff_1',
  }).state;
  const ordId = state.operations!.command!.orders[0].id;
  state = executeOperationalOrderStep(state, ordId).state;
  state = performRequestSupport(state, 'ambulancia').state;

  // Simulate mission completion cleanly
  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) {
      state.tiles[y][x].fire = 0;
      state.tiles[y][x].ember = false;
    }
  }
  for (const p of state.pois) {
    if (p.kind === 'victim') {
      p.revealed = true;
      p.rescued = true;
    }
  }
  state.hazardsIsolated = 2;
  state.waterSystem.telemetry.totalWaterUsedLiters = 450;

  const finalState = evaluateMissionOutcome(state);
  assert.equal(finalState.phase, 'victory');
  const ce = finalState.outcome!.commandEvaluation!;
  assert.ok(ce, 'MissionOutcome must include detailed commandEvaluation');
  assert.equal(ce.victimsRescued, ce.victimsTotal);
  assert.equal(ce.victimsLocated, ce.victimsTotal);
  assert.equal(ce.victimsLost, 0);
  assert.equal(ce.firefightersIncapacitated, 0);
  assert.equal(ce.neighborStatus, 'preservado');
  assert.equal(ce.resourcesConsumed.waterLiters, 450);
  assert.ok(ce.resourcesConsumed.supportsRequested.includes('Ambulância'));
  assert.equal(ce.ordersSummary.totalIssued, 1);
  assert.equal(ce.ordersSummary.completed, 1);
  assert.ok(ce.operationDurationTurns >= 1 && ce.operationDurationMinutes >= 2);
  assert.ok(ce.objectivesMet.length >= 3);
  assert.equal(ce.objectivesUnmet.length, 0);
  assert.ok(ce.decisionQualityVerdict.length > 20, 'Must produce qualitative verdict text');
  assert.ok(ce.timeline.some((t) => t.category === 'encerramento'), 'Closure milestone must appear in post-op timeline');
});

test('cmd 8: command center summary exposes live operational status, logistics, and critical alerts accurately', () => {
  const state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');
  state.waterSystem.truckWaterLiters = 200; // <= 25% -> low water alert
  state.firefighters[0].air = 20; // <= 30% -> critical EPR alert
  state.structuralIntegrity = 6; // <= 55% -> structure alert

  const summary = getCommandCenterSummary(state);
  assert.equal(summary.crew.length, 4);
  assert.ok(summary.alerts.some((a) => a.id === 'alert_water_low'));
  assert.ok(summary.alerts.some((a) => a.id === 'alert_ff_air_ff_1'));
  assert.ok(summary.alerts.some((a) => a.id === 'alert_structure'));
  assert.ok(summary.crew[0].equipmentShort.length > 0);
});

// =========================================================================
// FASE 1.1: AUDITORIA, REGRESSÃO E CONSOLIDAÇÃO DA SIMULAÇÃO INTEGRADA
// =========================================================================

test('audit11 1: gas explosion & flashover are blocked by intact walls and non-combustibles, breach cracked walls, and propagate interior ventilation', () => {
  let state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');

  // Clear all existing fires/gas/smoke so we isolate a deterministic gas explosion
  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) {
      state.tiles[y][x].fire = 0;
      state.tiles[y][x].ember = false;
      state.tiles[y][x].smoke = 0;
      state.tiles[y][x].gas = 0;
    }
  }

  // Find an interior wall edge between two interior tiles
  const wallEdge = Object.values(state.edges).find(
    (e) =>
      e.kind === 'wall' &&
      !e.isExterior &&
      state.tiles[e.a.y][e.a.x].roomType !== 'exterior' &&
      state.tiles[e.b.y][e.b.x].roomType !== 'exterior',
  )!;
  assert.ok(wallEdge, 'Expected an interior wall edge');

  const srcPos = wallEdge.a;
  const behindWallPos = wallEdge.b;

  // Case A: Intact wall (wallDamage = 0 -> cracks to 1 on blast, still NOT breached!) blocks fire into behindWallPos
  wallEdge.wallDamage = 0;
  state.tiles[srcPos.y][srcPos.x].gas = 2;
  state.tiles[srcPos.y][srcPos.x].fire = 1;
  state.tiles[behindWallPos.y][behindWallPos.x].combustible = 'high';
  state.tiles[behindWallPos.y][behindWallPos.x].fire = 0;

  const afterIntact = simulateFireAndSmokeTurn(state);
  assert.equal(afterIntact.state.edges[wallEdge.key].wallDamage, 1, 'Intact wall should crack to damage 1');
  assert.equal(
    afterIntact.state.tiles[behindWallPos.y][behindWallPos.x].fire,
    0,
    'Gas explosion must NOT ignite rooms behind an intact (merely cracked) wall',
  );

  // Case B: Already cracked wall (wallDamage = 1 -> ruptures to 2!) propagates blast into combustible tile & shares ventilation
  const crackedState = structuredClone(state);
  crackedState.edges[wallEdge.key].wallDamage = 1;
  crackedState.tiles[srcPos.y][srcPos.x].gas = 2;
  crackedState.tiles[srcPos.y][srcPos.x].fire = 1;
  crackedState.tiles[behindWallPos.y][behindWallPos.x].combustible = 'high';
  crackedState.tiles[behindWallPos.y][behindWallPos.x].fire = 0;

  const afterBreach = simulateFireAndSmokeTurn(crackedState);
  assert.equal(afterBreach.state.edges[wallEdge.key].wallDamage, 2, 'Cracked wall must rupture on explosion');
  assert.ok(
    afterBreach.state.tiles[behindWallPos.y][behindWallPos.x].fire >= 2,
    'Once wall ruptures, explosion must propagate fire into adjacent combustible tile',
  );
  assert.ok(
    afterBreach.events.some((e) => e.kind === 'structure_damage' && e.severity === 'critical'),
    'Wall rupture during gas explosion must emit critical structure_damage event',
  );

  // Case C: Non-combustible tile (combustible === 'none') does not catch fire even through ruptured wall
  const nonCombState = structuredClone(state);
  nonCombState.edges[wallEdge.key].wallDamage = 1;
  nonCombState.tiles[srcPos.y][srcPos.x].gas = 2;
  nonCombState.tiles[srcPos.y][srcPos.x].fire = 1;
  nonCombState.tiles[behindWallPos.y][behindWallPos.x].combustible = 'none';
  nonCombState.tiles[behindWallPos.y][behindWallPos.x].fire = 0;

  const afterNonComb = simulateFireAndSmokeTurn(nonCombState);
  assert.equal(
    afterNonComb.state.tiles[behindWallPos.y][behindWallPos.x].fire,
    0,
    'Explosion must not ignite non-combustible tile',
  );
});

test('audit11 2: 1-turn cooledTurns and protectedTurns shield firefighters from adjacent radiant heat before expiring', () => {
  const buildBase = () => {
    const s = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');
    for (let y = 0; y < s.height; y++) {
      for (let x = 0; x < s.width; x++) {
        s.tiles[y][x].fire = 0;
        s.tiles[y][x].ember = false;
        s.tiles[y][x].smoke = 0;
        s.tiles[y][x].gas = 0;
        s.tiles[y][x].cooledTurns = 0;
        s.tiles[y][x].protectedTurns = 0;
      }
    }
    // Place Nv.3 fire at (3,5) and firefighter at open adjacent tile (4,5)
    s.tiles[5][3].fire = 3;
    s.tiles[5][4].combustible = 'none';
    s.firefighters[0].pos = { x: 4, y: 5 };
    s.firefighters[0].heat = 0;
    s.firefighters[0].health = 100;
    return s;
  };

  const dryState = buildBase();
  const cooledState = buildBase();
  cooledState.tiles[5][4].cooledTurns = 1; // 1-turn cooling expires at end of fireStep, MUST still halve radiant heat in hazardStep!

  const dryAfter = endPlayerTurn(dryState);
  const cooledAfter = endPlayerTurn(cooledState);

  assert.equal(cooledAfter.tiles[5][4].cooledTurns, 0, '1-turn cooling should expire to 0 after turn end');
  assert.ok(
    cooledAfter.firefighters[0].heat < dryAfter.firefighters[0].heat,
    `1-turn cooled floor must halve radiant heat on the turn it is active (cooled=${cooledAfter.firefighters[0].heat} vs dry=${dryAfter.firefighters[0].heat})`,
  );
});

test('audit11 3: incapacitated firefighters do not burn SCBA air or emit phantom hazards, and downed carriers release carried teammates', () => {
  const state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');
  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) {
      state.tiles[y][x].fire = 0;
      state.tiles[y][x].ember = false;
      state.tiles[y][x].smoke = 0;
      state.tiles[y][x].gas = 0;
    }
  }

  // Already incapacitated firefighter standing in smoke + electrified floor
  const ff0 = state.firefighters[0];
  ff0.pos = { x: 4, y: 5 };
  ff0.status = 'incapacitated';
  ff0.operationalCondition = 'incapacitado';
  ff0.health = 0;
  ff0.air = 60;
  ff0.ap = 0;
  ff0.maxAp = 0;
  state.tiles[5][4].smoke = 3;
  state.tiles[5][4].electrified = true;

  // Second firefighter carrying ff0 gets knocked out by direct fire -> carryingId must clear cleanly
  const ff1 = state.firefighters[1];
  ff1.pos = { x: 5, y: 5 };
  ff1.health = 10;
  ff1.carryingId = ff0.id;
  ff1.carryingKind = 'firefighter';
  state.tiles[5][5].fire = 2;

  const hz = simulateHazardsTurn(state);
  const ff0After = hz.state.firefighters[0];
  const ff1After = hz.state.firefighters[1];

  assert.equal(ff0After.air, 60, 'Already incapacitated firefighter must not consume SCBA air');
  assert.equal(
    hz.events.some((e) => e.label.includes(ff0.callsign)),
    false,
    'Already incapacitated firefighter must not spam hazard/shock/SCBA events',
  );
  assert.equal(ff1After.status, 'incapacitated');
  assert.equal(ff1After.carryingId, null, 'Downed carrier must release carried teammate ID');
  assert.equal(ff1After.carryingKind, null);
  assert.deepEqual(ff0After.pos, ff1After.pos, 'Released teammate must remain at carrier collapse tile');
});

test('audit11 4: dry no_water hose lines still break under rubble/Nv.3 fire, and blocked hydrant supply path disconnects supplyingTruck', () => {
  let state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');

  // Connect Marcos's ABT line across several cells, then empty ABT so line becomes no_water
  state.firefighters[0].pos = { x: 4, y: 5 };
  state = performEstablishHoseLine(state, 'ff_1', 'truck', TRUCK_SOURCE_ID).state;
  const line = getFirefighterHoseLine(state, 'ff_1')!;
  line.status = 'no_water';
  state.waterSystem.truckWaterLiters = 0;

  // Drop rubble onto an intermediate cell of the dry hose line
  const midCell = line.path[Math.floor(line.path.length / 2)];
  state.tiles[midCell.y][midCell.x].rubble = true;

  // Connect hydrant supplying ABT, then verify:
  // Part A: Hydrant refills ABT, yet the rubble-crushed dry line becomes 'damaged' (NOT silently reconnected!)
  const hyd = state.waterSystem.hydrants[0];
  hyd.connected = true;
  hyd.supplyingTruck = true;
  const afterWaterA = simulateWaterSystemTurn(state);
  const lineAfterA = getFirefighterHoseLine(afterWaterA.state, 'ff_1')!;
  assert.equal(
    lineAfterA.status,
    'damaged',
    'Dry (no_water) hose line buried under rubble must transition to damaged instead of reconnecting on refill',
  );
  assert.ok(afterWaterA.events.some((e) => e.kind === 'hose_damaged'));

  // Part B: Obstructed supply path -> hydrant supplyingTruck must disconnect and NOT auto-refill ABT!
  const blockedSupplyState = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');
  const hydB = blockedSupplyState.waterSystem.hydrants[0];
  hydB.connected = true;
  hydB.supplyingTruck = true;
  blockedSupplyState.waterSystem.truckWaterLiters = 200;
  blockedSupplyState.tiles[hydB.pos.y][hydB.pos.x].rubble = true;

  const afterWaterB = simulateWaterSystemTurn(blockedSupplyState);
  assert.equal(
    afterWaterB.state.waterSystem.hydrants[0].supplyingTruck,
    false,
    'Obstructed supply line must disconnect supplyingTruck',
  );
  assert.equal(
    afterWaterB.state.waterSystem.truckWaterLiters,
    200,
    'Obstructed supply line must not auto-refill ABT',
  );
  assert.ok(
    afterWaterB.events.some((e) => e.kind === 'hose_disconnected'),
    'Severed supply line must emit hose_disconnected warning event',
  );
});

test('audit11 5: ABT depletion to 0 L logs scenario change & radio alert while portable extinguisher keeps working', () => {
  let state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');
  state = performPositionTruck(state, { x: 0, y: 5 }).state;
  state.firefighters[0].pos = { x: 3, y: 2 };
  state = performEstablishHoseLine(state, 'ff_1', 'truck', TRUCK_SOURCE_ID).state;
  state.firefighters[0].ap = 4;

  // Leave exact water for 1 hose attack so it hits 0 L
  state.waterSystem.truckWaterLiters = WATER_CONFIG.hoseAttackWaterLiters;
  state.tiles[1][3].fire = 2;

  const hit = performFightFire(state, 'ff_1', { x: 3, y: 1 }, 'hose');
  assert.equal(hit.ok, true);
  assert.equal(hit.state.waterSystem.truckWaterLiters, 0);
  assert.ok(
    hit.state.operations!.scenarioChanges.some((c) => c.includes('Água da ABT esgotada')),
    'Reaching 0 L must record a scenarioChange entry',
  );
  assert.ok(
    hit.state.operations!.radioMessages.some(
      (m) => m.sender === 'cenario' && m.text.includes('0 L'),
    ),
    'Reaching 0 L must emit a critical radio alert',
  );

  // Hose attack is now blocked, whereas portable extinguisher on ff_2 still works at 0 L!
  hit.state.tiles[2][4].fire = 1;
  hit.state.firefighters[1].pos = { x: 4, y: 3 };
  hit.state.firefighters[1].ap = 4;
  const extRes = performFightFire(hit.state, 'ff_2', { x: 4, y: 2 }, 'extinguisher');
  assert.equal(extRes.ok, true, 'Extinguisher must continue working when ABT reservoir is at 0 L');
});

test('audit11 6: ambulance healing in Safe Zone restores injured firefighter status, operationalCondition, and maxAp immediately', () => {
  let state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');
  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) {
      state.tiles[y][x].fire = 0;
      state.tiles[y][x].ember = false;
      state.tiles[y][x].smoke = 0;
    }
  }

  // Activate ambulance on scene and place injured firefighter (48 HP -> operationalCondition 'ferido', 3 PA) in Safe Zone
  state.operations!.ambulanceActive = true;
  const ff = state.firefighters[0];
  ff.pos = { x: 1, y: 4 };
  ff.health = 48;
  ff.exhaustion = 10;
  ff.heat = 0;
  ff.status = 'injured';
  ff.operationalCondition = 'ferido';
  ff.maxAp = 3;
  ff.ap = 3;

  // Ambulance adds +10 HP (48 -> 58 > 55): must immediately restore status, operationalCondition 'normal', maxAp=4, and ap=4!
  state = endPlayerTurn(state);
  const healed = state.firefighters[0];
  assert.equal(healed.health, 58);
  assert.equal(healed.status, 'operational', 'Healing via ambulance must restore operational status');
  assert.equal(healed.operationalCondition, 'normal', 'Healing above 55 HP via ambulance must clear ferido condition');
  assert.equal(healed.maxAp, 4, 'Restored operational firefighter must immediately regain 4 maxAp');
  assert.equal(healed.ap, 4, 'Restored operational firefighter must start turn with full 4 AP');
});

test('audit11 7: performConnectHydrant registers water_source recon discovery and escort rescue applies ambulance stabilization', () => {
  let state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');
  const hyd = state.waterSystem.hydrants[0];
  state.firefighters[0].pos = { x: hyd.pos.x, y: hyd.pos.y };
  state.firefighters[0].ap = 4;

  const conn = performConnectHydrant(state, 'ff_1', hyd.pos);
  assert.equal(conn.ok, true);
  assert.ok(
    conn.state.operations!.recon.discoveries.some((d) => d.category === 'water_source'),
    'Connecting hydrant must trigger immediate water_source reconnaissance discovery',
  );

  // Escort cooperative bleeding victim into Safe Zone with ambulanceActive = true and drop via performCarryOrDrop
  let escState = conn.state;
  escState.operations!.ambulanceActive = true;
  const v = escState.pois.find((p) => p.kind === 'victim')!;
  v.pos = { x: 1, y: 5 }; // Safe Zone
  v.revealed = true;
  v.rescued = false;
  v.bleeding = true;
  v.hemorrhageControlled = false;
  v.stabilized = false;
  v.behaviorState = 'cooperative';
  v.escortedBy = 'ff_2';
  escState.firefighters[1].pos = { x: 1, y: 5 };
  escState.firefighters[1].escortingVictimId = v.id;
  escState.firefighters[1].ap = 4;

  const release = performCarryOrDrop(escState, 'ff_2', { x: 1, y: 5 });
  assert.equal(release.ok, true);
  const rescued = release.state.pois.find((p) => p.id === v.id)!;
  assert.equal(rescued.rescued, true);
  assert.equal(rescued.stabilized, true, 'Ambulance on scene must immediately stabilize escorted rescued victim');
  assert.equal(rescued.bleeding, false);
  assert.equal(rescued.hemorrhageControlled, true);
  assert.ok(
    release.state.operations!.decisionsLog.some((d) => d.summary.includes(v.name)),
    'Escort rescue completion must be recorded in traceability decisionsLog',
  );
});

test('audit11 8: MissionOutcome preserves complete 6-part traceabilityReport alongside commandEvaluation', () => {
  const camp = createInitialCampaignState();
  const prep = createDefaultPreparationPlan(MISSION_RESIDENCIA_ALMEIDA.config, camp);
  prep.extraEquipmentByFf['ff_1'] = 'thermal_camera';
  prep.preRequestedSupports = ['ambulancia'];

  let state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing', camp, prep);
  // Trigger a recon discovery & support arrival
  const hyd = state.waterSystem.hydrants[0];
  state.firefighters[0].pos = { x: hyd.pos.x, y: hyd.pos.y };
  state = performConnectHydrant(state, 'ff_1', hyd.pos).state;
  state = endPlayerTurn(state);
  state = endPlayerTurn(state);

  // Finish mission cleanly
  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) {
      state.tiles[y][x].fire = 0;
      state.tiles[y][x].ember = false;
    }
  }
  for (const p of state.pois) {
    if (p.kind === 'victim') {
      p.revealed = true;
      p.rescued = true;
    }
  }
  const done = evaluateMissionOutcome(state);
  assert.equal(done.phase, 'victory');
  assert.ok(done.outcome?.traceabilityReport, 'traceabilityReport must be present');
  assert.ok(done.outcome?.commandEvaluation, 'commandEvaluation must remain intact alongside traceabilityReport');

  const tr = done.outcome!.traceabilityReport!;
  assert.ok(tr.dispatchSummary.occurrenceType.length > 0 && tr.dispatchSummary.address.length > 0);
  assert.ok(tr.discoveries.length >= 1, 'Recon discoveries must be populated');
  assert.ok(tr.beliefsOutcome.length >= 1, 'Initial dispatch beliefs must be populated');
  assert.ok(tr.supportsRequested.some((s) => s.name.includes('Ambulância')));
  assert.ok(tr.preparation.extraEquipmentAssigned.length >= 1, 'Extra ABT equipment must be recorded');
  assert.ok(tr.decisionsLog.length >= 2, 'Chronological decisionsLog must be recorded');
});







