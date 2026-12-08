import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CAPYBARA_MAX_CROWN_OFFSET_X,
  CAPYBARA_MAX_CROWN_OFFSET_Z,
  CAPYBARA_MAX_HOP_Y,
  createInitialTangerinePhysics,
  getCapybaraIdlePool,
  sampleCapybaraEarWiggle,
  sampleCapybaraZenChew,
  shapeCapybaraHeadPose,
  stepTangerinePhysics,
} from './capybaraMotion';

test('tangerine physics responds to tilt & bounce impulses and stays safely clamped on crown', () => {
  let state = createInitialTangerinePhysics();
  // Kick upward bounce and aggressive sideways acceleration (e.g. scruff swing)
  for (let i = 0; i < 40; i++) {
    state = stepTangerinePhysics(state, {
      dt: 1 / 60,
      headRoll: 0.45,
      headPitch: 0.35,
      headYaw: 0.2,
      bounceImpulse: i === 0 ? 1.8 : 0,
      lateralAccel: 3.5,
      petting: false,
      crossAmt: 0,
      sleepAmt: 0,
    });
    assert.ok(Number.isFinite(state.offsetX));
    assert.ok(Number.isFinite(state.offsetZ));
    assert.ok(Number.isFinite(state.hopY));
    assert.ok(Math.abs(state.offsetX) <= CAPYBARA_MAX_CROWN_OFFSET_X + 1e-6);
    assert.ok(Math.abs(state.offsetZ) <= CAPYBARA_MAX_CROWN_OFFSET_Z + 1e-6);
    assert.ok(state.hopY >= 0 && state.hopY <= CAPYBARA_MAX_HOP_Y + 1e-6);
  }

  // After returning head upright for 1.5s, tangerine settles calmly back near center & rests on crown
  for (let i = 0; i < 90; i++) {
    state = stepTangerinePhysics(state, {
      dt: 1 / 60,
      headRoll: 0,
      headPitch: 0,
      headYaw: 0,
      bounceImpulse: 0,
      lateralAccel: 0,
      petting: false,
      crossAmt: 0,
      sleepAmt: 0,
    });
  }
  assert.ok(Math.abs(state.offsetX) < 0.01);
  assert.ok(Math.abs(state.offsetZ) < 0.01);
  assert.equal(state.hopY, 0);
});

test('zen chew and ear wiggle envelopes start and end cleanly at zero', () => {
  const chewStart = sampleCapybaraZenChew(0);
  const chewMid = sampleCapybaraZenChew(0.35);
  const chewEnd = sampleCapybaraZenChew(1);
  assert.equal(chewStart.chewAmt, 0);
  assert.equal(chewEnd.chewAmt, 0);
  assert.ok(chewMid.cheekPuff > 0.2);

  const earStart = sampleCapybaraEarWiggle(0, -1);
  const earPeak = sampleCapybaraEarWiggle(0.25, -1);
  const earEnd = sampleCapybaraEarWiggle(1, -1);
  assert.ok(Math.abs(earStart.leftFlutter) < 1e-6);
  assert.ok(Math.abs(earEnd.leftFlutter) < 1e-6);
  assert.ok(Math.abs(earPeak.leftFlutter) > Math.abs(earPeak.rightFlutter));
});

test('capybara idle pool excludes cat-only behaviors and includes zenChew and earWiggle', () => {
  const shortPool = getCapybaraIdlePool(4);
  const longPool = getCapybaraIdlePool(10);
  assert.ok(shortPool.includes('zenChew'));
  assert.ok(shortPool.includes('earWiggle'));
  assert.ok(longPool.includes('stretch'));
  assert.ok(!longPool.includes('groom' as never));
  assert.ok(!longPool.includes('knead' as never));
  assert.ok(!longPool.includes('tail' as never));
});

test('shapeCapybaraHeadPose damps feline snappiness into calmer zen motion', () => {
  const shaped = shapeCapybaraHeadPose({
    yaw: 0.3,
    pitch: -0.1,
    roll: 0.2,
    crossAmt: 0,
    petActive: false,
    sleepAmt: 0,
  });
  assert.ok(Math.abs(shaped.yaw) < 0.3);
  assert.ok(Math.abs(shaped.roll) < 0.2);
});
