import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_AUDIO_SETTINGS,
  computeAmbienceTargetGain,
  normalizeAudioSettings,
  soundEngine,
} from '../audio/soundEngine';
import {
  MISSIONS,
  getMissionById,
} from '../game/missions';
import { createInitialMissionState } from '../game/engine';
import {
  computeFirefighterLimbPose,
  evaluateTileThreat,
  getTacticalPalette,
  pickCriticalFocusEvent,
} from './visualOptions';
import { TurnEvent } from '../game/types';

describe('Pillar 1 — Audio Mixer & Ambience', () => {
  it('normalizes and clamps audio mixer settings cleanly', () => {
    const normalized = normalizeAudioSettings({
      masterVolume: 1.8,
      sfxVolume: -0.4,
      ambienceVolume: Number.NaN,
      radioVolume: 0.42,
      muted: true,
    });

    assert.equal(normalized.masterVolume, 1);
    assert.equal(normalized.sfxVolume, 0);
    assert.equal(normalized.ambienceVolume, DEFAULT_AUDIO_SETTINGS.ambienceVolume);
    assert.equal(normalized.radioVolume, 0.42);
    assert.equal(normalized.muted, true);
  });

  it('computes dynamic ambience gain proportional to fire intensity and smoke', () => {
    const inactive = computeAmbienceTargetGain({
      activeFires: 6,
      maxFireLevel: 3,
      smokeCount: 10,
      active: false,
    });
    assert.equal(inactive, 0);

    const low = computeAmbienceTargetGain({
      activeFires: 1,
      maxFireLevel: 1,
      smokeCount: 2,
      active: true,
    });
    const high = computeAmbienceTargetGain({
      activeFires: 9,
      maxFireLevel: 3,
      smokeCount: 15,
      active: true,
    });

    assert.ok(low > 0, 'Active ambience should have positive gain');
    assert.ok(high > low, 'Heavier fire should increase ambience target gain');
    assert.ok(high <= 0.28, 'Ambience gain should stay safely bounded');
  });

  it('applies settings and toggles mute on soundEngine without DOM AudioContext', () => {
    const applied = soundEngine.applySettings({
      masterVolume: 0.7,
      sfxVolume: 0.6,
      ambienceVolume: 0.4,
      radioVolume: 0.9,
      muted: false,
    });
    assert.equal(applied.masterVolume, 0.7);
    assert.equal(soundEngine.isMuted(), false);

    const nowMuted = soundEngine.toggleMute();
    assert.equal(nowMuted, true);
    assert.equal(soundEngine.isMuted(), true);

    // Restore defaults for clean global state
    soundEngine.applySettings(DEFAULT_AUDIO_SETTINGS);
  });
});

describe('Pillar 1 — OC-07 Multi-Story Mission (Sobrado Aurora)', () => {
  it('registers OC-07 with 2nd floor bounds, staircase, ABT ladder access, and dispatch/radio data', () => {
    const oc07 = getMissionById('sobrado_aurora');
    assert.equal(oc07.config.id, 'sobrado_aurora');
    assert.equal(oc07.config.scenarioType, 'sobrado');
    assert.equal(oc07.config.hasSecondFloor, true);
    assert.ok(oc07.config.secondFloorBounds, 'OC-07 should define secondFloorBounds');
    assert.ok((oc07.config.staircaseTiles?.length ?? 0) >= 2, 'OC-07 should define internal staircase tiles');
    assert.ok(oc07.config.ladderAccessPos, 'OC-07 should define ABT ladder access position');
    assert.ok(MISSIONS.some((m) => m.config.id === 'sobrado_aurora'));

    const state = createInitialMissionState(oc07);
    assert.ok(state.operations?.dispatch.address.includes('Aurora'));

    let floor1Count = 0;
    let floor2Count = 0;
    let staircaseCount = 0;
    let ladderAccessCount = 0;
    for (let y = 0; y < state.height; y++) {
      for (let x = 0; x < state.width; x++) {
        const tile = state.tiles[y][x];
        if (tile.floor === 2) floor2Count++;
        else floor1Count++;
        if (tile.isStaircase) staircaseCount++;
        if (tile.isLadderAccess) ladderAccessCount++;
      }
    }

    assert.ok(floor1Count > 0, 'Should have 1st floor tiles');
    assert.ok(floor2Count >= 12, 'Should have substantial 2nd floor footprint');
    assert.ok(staircaseCount >= 2, 'Should mark internal staircase tiles');
    assert.equal(ladderAccessCount, 1, 'Should mark the ABT ladder balcony landing tile');
  });
});

describe('Pillar 1 — Visual Options, Threat Evaluation, Camera Focus & Articulated Limbs', () => {
  it('provides distinct Okabe-Ito colorblind-safe tactical palette', () => {
    const standard = getTacticalPalette(false);
    const cb = getTacticalPalette(true);

    assert.notEqual(standard.threatFire, cb.threatFire);
    assert.notEqual(standard.threatGas, cb.threatGas);
    assert.notEqual(standard.victimHealthy, cb.victimHealthy);
    assert.notEqual(cb.threatFire, cb.threatGas);
    assert.notEqual(cb.doorOpen, cb.doorLocked);
  });

  it('evaluates tile threats for fire, radiant heat, gas, electrical, and structure', () => {
    const oc07 = getMissionById('sobrado_aurora');
    const state = createInitialMissionState(oc07);

    // Find a burning tile
    const fireTile = state.tiles.flat().find((t) => t.fire >= 1);
    assert.ok(fireTile, 'OC-07 should have initial fire tiles');
    assert.equal(evaluateTileThreat(state, fireTile!).kind, 'fire');

    // Synthetic gas & structural threat checks
    const sampleTile = { ...state.tiles[0][0], fire: 0, smoke: 0, gas: 2, hazardFuel: false };
    assert.equal(evaluateTileThreat(state, sampleTile).kind, 'gas');

    const rubbleTile = { ...state.tiles[0][0], fire: 0, smoke: 0, gas: 0, hazardFuel: false, rubble: true };
    assert.equal(evaluateTileThreat(state, rubbleTile).kind, 'structure');
  });

  it('picks highest-priority critical event for brief camera focus', () => {
    const events: TurnEvent[] = [
      { id: '1', kind: 'fire_spread', label: 'Fogo', detail: 'Fogo', severity: 'warning', pos: { x: 2, y: 2 } },
      { id: '2', kind: 'flashover', label: 'Flashover', detail: 'Flashover!', severity: 'critical', pos: { x: 4, y: 3 } },
      { id: '3', kind: 'gas_explosion', label: 'Explosão', detail: 'Explosão!', severity: 'critical', pos: { x: 6, y: 5 } },
    ];

    const picked = pickCriticalFocusEvent(events);
    assert.ok(picked);
    assert.deepEqual(picked!.pos, { x: 6, y: 5 });
    assert.ok(picked!.shakeTrauma >= 0.75);
    assert.ok(picked!.holdDurationMs >= 1000);

    const noCritical = pickCriticalFocusEvent([
      { id: '4', kind: 'smoke_spread', label: 'Fumaça', detail: 'Fumaça', severity: 'info', pos: { x: 1, y: 1 } },
    ]);
    assert.equal(noCritical, null);
  });

  it('computes alternating walking stride, carrying posture, and action limb poses', () => {
    const strideA = computeFirefighterLimbPose({
      moving: true,
      walkPhase: Math.PI / 2,
      carrying: false,
      actionKind: 'none',
      actionProgress: 0,
      incapacitated: false,
    });
    assert.ok(strideA.leftLegRotX > 0.4, 'Left leg should swing forward');
    assert.ok(strideA.rightLegRotX < -0.4, 'Right leg should swing backward');
    assert.ok(strideA.leftArmRotX < 0 && strideA.rightArmRotX > 0, 'Arms counter-swing legs');

    const carryingPose = computeFirefighterLimbPose({
      moving: true,
      walkPhase: Math.PI / 2,
      carrying: true,
      actionKind: 'none',
      actionProgress: 0,
      incapacitated: false,
    });
    assert.ok(carryingPose.leftArmRotX < -1 && carryingPose.rightArmRotX < -1, 'Carrying raises both arms');

    const breachMid = computeFirefighterLimbPose({
      moving: false,
      walkPhase: 0,
      carrying: false,
      actionKind: 'breach',
      actionProgress: 0.35,
      incapacitated: false,
    });
    assert.ok(breachMid.rightArmRotX < -1.5, 'Breach winds up tool overhead');

    const thermalMid = computeFirefighterLimbPose({
      moving: false,
      walkPhase: 0,
      carrying: false,
      actionKind: 'thermal',
      actionProgress: 0.25,
      incapacitated: false,
    });
    assert.ok(thermalMid.rightArmRotX < -0.5, 'Thermal raises FLIR camera');
    assert.ok(Math.abs(thermalMid.rightArmRotZ) > 0.2, 'Thermal sweeps camera horizontally');
  });
});
