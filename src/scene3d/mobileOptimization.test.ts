import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeEffectivePixelRatio,
  GRAPHICS_QUALITY_PRESETS,
  resolveAutoQualityTier,
  resolveGraphicsConfig,
  stepDownQualityTier,
  type DeviceGraphicsCapabilities,
} from './graphicsQuality.ts';
import { TacticalGestureTracker } from './touchGestures.ts';

function makeCaps(overrides: Partial<DeviceGraphicsCapabilities> = {}): DeviceGraphicsCapabilities {
  return {
    isSoftwareGl: false,
    gpuRenderer: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 Direct3D11)',
    deviceMemoryGb: 16,
    hardwareConcurrency: 12,
    maxTextureSize: 16384,
    devicePixelRatio: 2,
    viewportWidth: 1440,
    viewportHeight: 900,
    isCoarsePointer: false,
    prefersReducedMotion: false,
    ...overrides,
  };
}

describe('Adaptive 3D Graphics Quality', () => {
  it('preserves high quality on modern desktop/laptop GPUs', () => {
    const caps = makeCaps();
    assert.equal(resolveAutoQualityTier(caps), 'high');
    const cfg = resolveGraphicsConfig(caps, 'auto');
    assert.equal(cfg.tier, 'high');
    assert.equal(cfg.shadowsEnabled, true);
    assert.equal(cfg.shadowMapSize, 1024);
    assert.equal(cfg.maxFireLights, 4);
    assert.equal(cfg.envMapEnabled, true);
  });

  it('selects medium quality on typical mid-range mobile phones and tablets', () => {
    const midPhone = makeCaps({
      gpuRenderer: 'Adreno (TM) 642L',
      deviceMemoryGb: 6,
      hardwareConcurrency: 8,
      devicePixelRatio: 3,
      viewportWidth: 390,
      viewportHeight: 844,
      isCoarsePointer: true,
    });
    assert.equal(resolveAutoQualityTier(midPhone), 'medium');
    const cfg = resolveGraphicsConfig(midPhone, 'auto');
    assert.equal(cfg.pixelRatioCap, 1.5);
    assert.equal(cfg.maxFireLights, 2);
    assert.equal(cfg.shadowsEnabled, true);
    assert.equal(computeEffectivePixelRatio(3, cfg), 1.5);
  });

  it('preserves high quality on flagship mobile GPUs with ample RAM/cores', () => {
    const flagshipPhone = makeCaps({
      gpuRenderer: 'Apple GPU',
      deviceMemoryGb: 8,
      hardwareConcurrency: 6,
      devicePixelRatio: 3,
      viewportWidth: 390,
      viewportHeight: 844,
      isCoarsePointer: true,
    });
    assert.equal(resolveAutoQualityTier(flagshipPhone), 'high');
    const cfg = resolveGraphicsConfig(flagshipPhone, 'auto');
    assert.equal(computeEffectivePixelRatio(3, cfg), 2);
  });

  it('selects low quality on constrained low-end mobile devices and software GL while keeping envMapEnabled', () => {
    const budgetPhone = makeCaps({
      gpuRenderer: 'Mali-G52 MC2',
      deviceMemoryGb: 3,
      hardwareConcurrency: 4,
      devicePixelRatio: 2.5,
      viewportWidth: 360,
      viewportHeight: 800,
      isCoarsePointer: true,
    });
    assert.equal(resolveAutoQualityTier(budgetPhone), 'low');
    const lowCfg = resolveGraphicsConfig(budgetPhone, 'auto');
    assert.equal(lowCfg.shadowsEnabled, false);
    assert.equal(lowCfg.pixelRatioCap, 1);
    assert.equal(lowCfg.envMapEnabled, true);
    assert.equal(computeEffectivePixelRatio(2.5, lowCfg), 1);

    const swiftShader = makeCaps({
      isSoftwareGl: true,
      gpuRenderer: 'Google SwiftShader',
    });
    const swCfg = resolveGraphicsConfig(swiftShader, 'high');
    assert.equal(swCfg.tier, 'low');
    assert.equal(swCfg.shadowsEnabled, false);
    assert.equal(swCfg.envMapEnabled, true);
  });

  it('honors manual quality override on hardware WebGL and steps down gracefully under FPS pressure', () => {
    const caps = makeCaps({
      gpuRenderer: 'Adreno (TM) 642L',
      viewportWidth: 390,
      viewportHeight: 844,
      isCoarsePointer: true,
    });
    assert.equal(resolveGraphicsConfig(caps, 'high').tier, 'high');
    assert.equal(resolveGraphicsConfig(caps, 'low').tier, 'low');
    assert.equal(stepDownQualityTier('high'), 'medium');
    assert.equal(stepDownQualityTier('medium'), 'low');
    assert.equal(stepDownQualityTier('low'), 'low');
    assert.equal(GRAPHICS_QUALITY_PRESETS.low.maxSmokeLayersPerTile, 1);
    assert.equal(GRAPHICS_QUALITY_PRESETS.high.maxSmokeLayersPerTile, 3);
  });
});

describe('Tactical Touch Gesture Disambiguation', () => {
  it('treats stationary single-finger touch within slop as a tap', () => {
    const tracker = new TacticalGestureTracker();
    const down = tracker.onPointerDown(1, 'touch', 0, 120, 240, 1000);
    assert.equal(down.startLongPressCandidate, true);

    const move = tracker.onPointerMove(1, 128, 246); // ~10px < 14px slop
    assert.equal(move.movedBeyondSlop, false);

    const up = tracker.onPointerUp(1, 128, 246, 1140);
    assert.equal(up.kind, 'tap');
    if (up.kind === 'tap') {
      assert.equal(up.button, 0);
      assert.equal(up.clientX, 128);
      assert.equal(up.clientY, 246);
    }
  });

  it('suppresses tap after 1-finger camera pan drag beyond slop', () => {
    const tracker = new TacticalGestureTracker();
    tracker.onPointerDown(1, 'touch', 0, 100, 100, 1000);
    const move = tracker.onPointerMove(1, 130, 110); // > 14px slop
    assert.equal(move.movedBeyondSlop, true);

    const up = tracker.onPointerUp(1, 130, 110, 1250);
    assert.deepEqual(up, { kind: 'ignore', reason: 'moved' });
  });

  it('suppresses accidental taps on both finger releases and cooldown after 2-finger pinch zoom', () => {
    const tracker = new TacticalGestureTracker();
    tracker.onPointerDown(1, 'touch', 0, 100, 200, 1000);
    const second = tracker.onPointerDown(2, 'touch', 0, 220, 200, 1020);
    assert.equal(second.startLongPressCandidate, false);
    assert.equal(tracker.isMultiTouchActive(), true);

    tracker.onPointerMove(1, 80, 200);
    tracker.onPointerMove(2, 240, 200);

    const up1 = tracker.onPointerUp(2, 240, 200, 1200);
    assert.deepEqual(up1, { kind: 'ignore', reason: 'multitouch' });

    const up2 = tracker.onPointerUp(1, 80, 200, 1230);
    assert.deepEqual(up2, { kind: 'ignore', reason: 'multitouch' });

    // Immediate stray tap within 220ms cooldown is also suppressed
    tracker.onPointerDown(3, 'touch', 0, 160, 210, 1320);
    const strayUp = tracker.onPointerUp(3, 160, 210, 1360);
    assert.deepEqual(strayUp, { kind: 'ignore', reason: 'multitouch' });

    // Tap after cooldown works normally
    tracker.onPointerDown(4, 'touch', 0, 160, 210, 1500);
    const validUp = tracker.onPointerUp(4, 160, 210, 1560);
    assert.equal(validUp.kind, 'tap');
  });

  it('triggers long-press inspect on stationary touch and suppresses tap on release', () => {
    const tracker = new TacticalGestureTracker();
    tracker.onPointerDown(7, 'touch', 0, 180, 300, 2000);

    const early = tracker.tryTriggerLongPress(7, 2200);
    assert.equal(early.triggered, false);

    const ready = tracker.tryTriggerLongPress(7, 2500);
    assert.equal(ready.triggered, true);
    assert.equal(ready.clientX, 180);
    assert.equal(ready.clientY, 300);

    const up = tracker.onPointerUp(7, 180, 300, 2550);
    assert.deepEqual(up, { kind: 'ignore', reason: 'long_press_consumed' });
  });

  it('uses tighter slop for mouse drags', () => {
    const tracker = new TacticalGestureTracker();
    tracker.onPointerDown(1, 'mouse', 0, 300, 300, 5000);
    const move = tracker.onPointerMove(1, 311, 300); // 11px > 8px mouse slop
    assert.equal(move.movedBeyondSlop, true);

    const up = tracker.onPointerUp(1, 311, 300, 5120);
    assert.deepEqual(up, { kind: 'ignore', reason: 'moved' });
  });
});
