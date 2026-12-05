import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildThicknessLayers,
  clampTiltX,
  computeShadowMetrics,
  computeSpecularMetrics,
  didCrossFrontFacing,
  MAX_TILT_X_DEG,
  nearestFrontTargetDeg,
  REDUCE_MOTION_STEP_DEG,
  stepEaseToTarget,
  stepMomentumFrame,
} from './rotatableBadgeLogic.ts';

test('vertical tilt is clamped within ±20 degrees', () => {
  assert.equal(clampTiltX(45), MAX_TILT_X_DEG);
  assert.equal(clampTiltX(-60), -MAX_TILT_X_DEG);
  assert.equal(clampTiltX(12.5), 12.5);
});

test('momentum spins continuously past 360 deg and settles smoothly via friction', () => {
  let state = { yaw: 20, tiltX: 10, velocityYaw: 1400 };
  let totalCrossings = 0;

  for (let i = 0; i < 240; i++) {
    const res = stepMomentumFrame(state, 1 / 60);
    if (res.crossedFront) totalCrossings += 1;
    state = res.next;
    if (res.settled) break;
  }

  assert.ok(state.yaw > 360, `Expected multi-turn spin past 360°, got ${state.yaw}`);
  assert.ok(totalCrossings >= 1, 'Expected at least 1 front-facing crossing');
  assert.equal(state.velocityYaw, 0);
  assert.equal(state.tiltX, 0);
});

test('momentum works smoothly in negative direction too', () => {
  let state = { yaw: -10, tiltX: -8, velocityYaw: -1200 };
  for (let i = 0; i < 240; i++) {
    const res = stepMomentumFrame(state, 1 / 60);
    state = res.next;
    if (res.settled) break;
  }
  assert.ok(state.yaw < -360);
});

test('didCrossFrontFacing fires on 0/360 crossings and ignores +-180 crossings', () => {
  assert.equal(didCrossFrontFacing(-5, 4), true);
  assert.equal(didCrossFrontFacing(356, 363), true);
  assert.equal(didCrossFrontFacing(362, 358), true);
  // Crossing the back face (180 deg) must NOT fire front tick
  assert.equal(didCrossFrontFacing(176, 184), false);
});

test('auto-settle eases smoothly to nearest front-facing multiple of 360', () => {
  const target = nearestFrontTargetDeg(410);
  assert.equal(target, 360);

  let yaw = 410;
  let tilt = 14;
  let done = false;
  for (let i = 0; i < 180; i++) {
    const step = stepEaseToTarget(yaw, tilt, target, 1 / 60);
    yaw = step.yaw;
    tilt = step.tiltX;
    done = step.done;
    if (done) break;
  }
  assert.equal(done, true);
  assert.equal(yaw, 360);
  assert.equal(tilt, 0);
});

test('thickness stack generates 8 to 12 solid medallion layers spaced 1px apart', () => {
  const layers = buildThicknessLayers(10);
  assert.equal(layers.length, 8); // 8 inner slices + front + back = 10 total layers
  for (let i = 1; i < layers.length; i++) {
    assert.ok(layers[i].brightness < layers[i - 1].brightness);
  }
});

test('shadow shrinks at edge-on 90 deg and specular sweeps across yaw', () => {
  const frontShadow = computeShadowMetrics(0);
  const edgeShadow = computeShadowMetrics(90);
  assert.ok(edgeShadow.scaleX < frontShadow.scaleX);
  assert.ok(edgeShadow.opacity < frontShadow.opacity);

  const specLeft = computeSpecularMetrics(-45);
  const specRight = computeSpecularMetrics(45);
  assert.ok(specRight.offsetPercent > specLeft.offsetPercent);
  assert.equal(REDUCE_MOTION_STEP_DEG, 45);
});
