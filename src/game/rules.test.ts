import test from 'node:test';
import assert from 'node:assert/strict';
import {
  performBreach,
  performCallReinforcement,
  performCarryOrDrop,
  performFightFire,
  performFirstAid,
  performInspect,
  performIsolate,
  performMove,
  performProtect,
  performResupply,
  performSupport,
  performThermalScan,
  performToggleEdge,
  performTradeEquipment,
  toggleFirefighterSquad,
  toggleScba,
} from './actions';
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
import { countActiveFires, createInitialMissionState, endPlayerTurn, evaluateMissionOutcome } from './engine';
import { computeReachableTiles, edgeKey, posEqual } from './map';
import {
  MISSION_DEPOSITO_VERTICE,
  MISSION_PADARIA_CENTRAL,
  MISSION_RESIDENCIA_ALMEIDA,
} from './missions';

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
  // Put Marcos (hose + firefighting specialty) in Kitchen (3,2) facing fire at (3,1) [Nv.2] and (2,2) [Nv.1]
  state.firefighters[0].pos = { x: 3, y: 2 };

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
  // Put Marcos at (4,4) with hose and protect the open doorway tile (4,3)
  state.firefighters[0].pos = { x: 4, y: 4 };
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
  const state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing', camp);
  state.firefighters[0].pos = { x: 2, y: 5 };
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
  // Marcos actively extinguishes fire, while Beatriz stays passive
  state.firefighters[0].pos = { x: 3, y: 2 };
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


