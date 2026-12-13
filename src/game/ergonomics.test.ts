import test from 'node:test';
import assert from 'node:assert/strict';
import { performMove, toggleScba } from './actions';
import { issueOperationalOrder } from './command';
import {
  executeActiveOperationalOrdersBatch,
  getExecutableActiveOrders,
} from './commandExecution';
import { createInitialMissionState, endPlayerTurn, evaluateMissionOutcome } from './engine';
import {
  createMissionAutosavePayload,
  getTurnAnimationDurationMs,
  normalizeErgonomicsSettings,
  popUndoEntry,
  pushUndoEntry,
  UndoEntry,
  validateMissionAutosave,
} from './ergonomics';
import { edgeKey } from './map';
import { MISSION_RESIDENCIA_ALMEIDA } from './missions';
import { appendReplayFrame, captureReplayFrame, MAX_REPLAY_FRAMES } from './replay';
import { resolveSmartClickAction } from './smartClick';

test('turn speed settings normalize cleanly and map to expected animation durations', () => {
  assert.equal(getTurnAnimationDurationMs('normal'), 1250);
  assert.equal(getTurnAnimationDurationMs('rapido'), 550);
  assert.equal(getTurnAnimationDurationMs('instantaneo'), 120);

  const normalized = normalizeErgonomicsSettings({
    turnSpeed: 'rapido',
    smartClickEnabled: false,
  });
  assert.equal(normalized.turnSpeed, 'rapido');
  assert.equal(normalized.smartClickEnabled, false);

  const fallback = normalizeErgonomicsSettings({
    turnSpeed: 'invalid' as unknown as 'normal',
  });
  assert.equal(fallback.turnSpeed, 'normal');
  assert.equal(fallback.smartClickEnabled, true);
});

test('active mission autosave serializes playing/paused state, preserves replay frames, and rejects invalid/completed states', () => {
  const state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');
  const nextTurn = endPlayerTurn(state);

  const payload = createMissionAutosavePayload(nextTurn);
  assert.ok(payload, 'Expected valid autosave payload for active mission');
  assert.equal(payload.missionId, MISSION_RESIDENCIA_ALMEIDA.config.id);
  assert.equal(payload.turn, 2);
  assert.equal(payload.state.phase, 'playing');
  assert.ok((payload.state.replayFrames?.length ?? 0) >= 2);

  // Round-trip through JSON & validator
  const roundTripped = validateMissionAutosave(JSON.parse(JSON.stringify(payload)));
  assert.ok(roundTripped);
  assert.equal(roundTripped.turn, 2);
  assert.equal(roundTripped.state.replayFrames?.length, payload.state.replayFrames?.length);

  // Paused state normalizes to playing on autosave
  const pausedPayload = createMissionAutosavePayload({ ...nextTurn, phase: 'paused' });
  assert.ok(pausedPayload);
  assert.equal(pausedPayload.state.phase, 'playing');

  // Title/victory/defeat states do not create autosave
  assert.equal(createMissionAutosavePayload({ ...state, phase: 'title' }), null);
  assert.equal(createMissionAutosavePayload({ ...state, phase: 'victory' }), null);
  assert.equal(validateMissionAutosave({ version: 999 }), null);
});

test('undo stack deep-clones states, restores previous state cleanly, and enforces max depth', () => {
  const initial = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');
  const ff0 = initial.firefighters[0];
  let stack: UndoEntry[] = [];

  stack = pushUndoEntry(stack, initial, 'Mover');
  const moveRes = performMove(initial, ff0.id, { x: ff0.pos.x + 1, y: ff0.pos.y });
  assert.equal(moveRes.ok, true);

  stack = pushUndoEntry(stack, moveRes.state, 'EPR');
  const scbaRes = toggleScba(moveRes.state, ff0.id);
  assert.equal(scbaRes.ok, true);

  // Pop last action (SCBA)
  const pop1 = popUndoEntry(stack);
  assert.ok(pop1.entry);
  assert.equal(pop1.entry.label, 'EPR');
  assert.equal(pop1.entry.state.firefighters[0].pos.x, ff0.pos.x + 1);
  assert.equal(pop1.remaining.length, 1);

  // Pop first action (Move)
  const pop2 = popUndoEntry(pop1.remaining);
  assert.ok(pop2.entry);
  assert.equal(pop2.entry.label, 'Mover');
  assert.equal(pop2.entry.state.firefighters[0].pos.x, ff0.pos.x);
  assert.equal(pop2.entry.state.firefighters[0].ap, ff0.ap);
  assert.equal(pop2.remaining.length, 0);

  // Max depth cap
  let deepStack: UndoEntry[] = [];
  for (let i = 0; i < 10; i++) {
    deepStack = pushUndoEntry(deepStack, initial, `Step ${i}`, 4);
  }
  assert.equal(deepStack.length, 4);
  assert.equal(deepStack[0].label, 'Step 6');
  assert.equal(deepStack[3].label, 'Step 9');
});

test('smart click resolves allied firefighter selection, doors, hazards, fire, victims, and movement', () => {
  const state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');
  const ff0 = state.firefighters[0];
  const ff1 = state.firefighters[1];

  // 1. Clicking another firefighter selects them
  const selAction = resolveSmartClickAction(state, ff1.pos);
  assert.equal(selAction.kind, 'select_firefighter');
  if (selAction.kind === 'select_firefighter') {
    assert.equal(selAction.firefighterId, ff1.id);
  }

  // 2. Clicking an adjacent closed door triggers 'door'
  const stateWithDoor = structuredClone(state);
  const doorTarget = { x: ff0.pos.x + 1, y: ff0.pos.y };
  stateWithDoor.edges[edgeKey(ff0.pos, doorTarget)] = {
    key: edgeKey(ff0.pos, doorTarget),
    a: ff0.pos,
    b: doorTarget,
    kind: 'door',
    wallDamage: 0,
    isExterior: false,
    doorState: 'closed',
  };
  const doorAction = resolveSmartClickAction(stateWithDoor, doorTarget);
  assert.equal(doorAction.kind, 'mode_action');
  if (doorAction.kind === 'mode_action') {
    assert.equal(doorAction.mode, 'door');
  }

  // 3. Clicking an adjacent locked door triggers 'breach'
  const stateWithLocked = structuredClone(state);
  stateWithLocked.edges[edgeKey(ff0.pos, doorTarget)] = {
    key: edgeKey(ff0.pos, doorTarget),
    a: ff0.pos,
    b: doorTarget,
    kind: 'door',
    wallDamage: 0,
    isExterior: false,
    doorState: 'locked',
  };
  const breachAction = resolveSmartClickAction(stateWithLocked, doorTarget);
  assert.equal(breachAction.kind, 'mode_action');
  if (breachAction.kind === 'mode_action') {
    assert.equal(breachAction.mode, 'breach');
  }

  // 4. Clicking an adjacent active fire triggers extinguisher/hose/foam when firefighter has a valid tool,
  //    and safely inspects (never walking into flames) when firefighter has no firefighting tool/foam!
  const openAdjPos = { x: ff0.pos.x, y: ff0.pos.y - 1 }; // (1,3) is open exterior yard with no wall
  const stateWithFire = structuredClone(state);
  stateWithFire.tiles[openAdjPos.y][openAdjPos.x].fire = 2;
  stateWithFire.tiles[openAdjPos.y][openAdjPos.x].visible = true;
  stateWithFire.tiles[openAdjPos.y][openAdjPos.x].explored = true;

  const fireAction = resolveSmartClickAction(stateWithFire, openAdjPos);
  assert.equal(fireAction.kind, 'mode_action');
  if (fireAction.kind === 'mode_action') {
    assert.ok(['hose', 'extinguisher', 'foam'].includes(fireAction.mode));
  }

  // Strip extinguisher & foam so firefighter cannot attack -> Smart Click must NOT walk into fire
  const stateNoTools = structuredClone(stateWithFire);
  stateNoTools.firefighters[0].equipment = stateNoTools.firefighters[0].equipment.filter(
    (e) => e.kind !== 'extinguisher',
  );
  stateNoTools.waterSystem.foamLiters = 0;
  const fireUnsafeAction = resolveSmartClickAction(stateNoTools, openAdjPos);
  assert.equal(fireUnsafeAction.kind, 'inspect_tile');

  // 5. Clicking an adjacent revealed unstabilized victim triggers first_aid
  const stateWithVictim = structuredClone(state);
  stateWithVictim.pois[0].kind = 'victim';
  stateWithVictim.pois[0].pos = openAdjPos;
  stateWithVictim.pois[0].revealed = true;
  stateWithVictim.pois[0].stabilized = false;
  stateWithVictim.pois[0].triageEvaluated = false;
  stateWithVictim.pois[0].rescued = false;
  stateWithVictim.pois[0].lost = false;
  stateWithVictim.pois[0].trappedInRubble = false;
  stateWithVictim.pois[0].behaviorState = 'cooperative';
  const vicAction = resolveSmartClickAction(stateWithVictim, openAdjPos);
  assert.equal(vicAction.kind, 'mode_action');
  if (vicAction.kind === 'mode_action') {
    assert.equal(vicAction.mode, 'first_aid');
  }

  // 6. Clicking an adjacent open reachable tile triggers move
  const moveAction = resolveSmartClickAction(state, openAdjPos);
  assert.equal(moveAction.kind, 'mode_action');
  if (moveAction.kind === 'mode_action') {
    assert.equal(moveAction.mode, 'move');
  }
});

test('batch order execution runs one step for each active order in sequence', () => {
  let state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');
  const issueRes = issueOperationalOrder(state, {
    kind: 'avancar',
    scope: 'all',
    targetPos: { x: 4, y: 3 },
    targetLabel: 'Sala',
  });
  assert.equal(issueRes.ok, true);
  state = issueRes.state;

  const activeBefore = getExecutableActiveOrders(state);
  assert.equal(activeBefore.length, state.firefighters.length);

  const initialPositions = state.firefighters.map((f) => ({ ...f.pos }));
  const batchRes = executeActiveOperationalOrdersBatch(state);
  assert.equal(batchRes.ok, true);
  assert.ok(batchRes.executedCount >= 2, `Expected at least 2 orders to advance, got ${batchRes.executedCount}`);

  // Confirm multiple firefighters actually moved and spent AP
  const movedCount = batchRes.state.firefighters.filter(
    (f, i) => f.pos.x !== initialPositions[i].x || f.pos.y !== initialPositions[i].y,
  ).length;
  assert.ok(movedCount >= 2, `Expected at least 2 firefighters to move in batch, got ${movedCount}`);
});

test('replay frames are recorded at mission start, each turn end, and final outcome snapshot', () => {
  let state = createInitialMissionState(MISSION_RESIDENCIA_ALMEIDA, 'playing');
  assert.equal(state.replayFrames?.length, 1);
  assert.equal(state.replayFrames?.[0].turn, 1);

  state = endPlayerTurn(state);
  assert.equal(state.replayFrames?.length, 2);
  assert.equal(state.replayFrames?.[1].turn, 2);

  state = endPlayerTurn(state);
  assert.equal(state.replayFrames?.length, 3);
  assert.equal(state.replayFrames?.[2].turn, 3);

  // Force clean victory to confirm outcome carries replayFrames & mapMeta
  const winReady = structuredClone(state);
  for (let y = 0; y < winReady.height; y++) {
    for (let x = 0; x < winReady.width; x++) {
      winReady.tiles[y][x].fire = 0;
    }
  }
  for (const p of winReady.pois) {
    if (p.kind === 'victim') {
      p.rescued = true;
      p.lost = false;
    }
  }
  const finished = evaluateMissionOutcome(winReady);
  assert.equal(finished.phase, 'victory');
  assert.ok(finished.outcome?.replayFrames && finished.outcome.replayFrames.length >= 3);
  assert.ok(finished.outcome?.replayMapMeta);
  assert.equal(finished.outcome?.replayMapMeta?.width, state.width);

  // Cap test
  let frames = state.replayFrames ?? [];
  for (let i = 0; i < MAX_REPLAY_FRAMES + 10; i++) {
    frames = appendReplayFrame(frames, captureReplayFrame({ ...state, turn: i + 10 }));
  }
  assert.equal(frames.length, MAX_REPLAY_FRAMES);
  assert.equal(frames[0].turn, 1);
});
