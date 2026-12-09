import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getCaodiniuIdlePool,
  sampleCaodiniuGlare,
  sampleCaodiniuRuminate,
  sampleCaodiniuSigh,
  shapeCaodiniuHeadPose,
} from './caodiniuMotion';

test('sampleCaodiniuSigh inhales briefly, slumps mid-sigh with deeper furrow, and returns cleanly to zero', () => {
  const start = sampleCaodiniuSigh(0);
  const inhale = sampleCaodiniuSigh(0.18);
  const mid = sampleCaodiniuSigh(0.58);
  const end = sampleCaodiniuSigh(1);

  assert.equal(start.slump, 0);
  assert.equal(start.furrow, 0);
  assert.ok(inhale.breath > 0.3, 'should inhale positively near start');
  assert.ok(mid.slump > 0.85, 'should reach strong emo slump mid-sigh');
  assert.ok(mid.furrow > 0.65, 'should deepen brow furrow during sigh');
  assert.ok(mid.headPitch > 0.05, 'chin should dip during sigh');
  assert.equal(end.slump, 0);
  assert.equal(end.furrow, 0);
});

test('sampleCaodiniuGlare drives directional gaze, head yaw, and asymmetric brow tension', () => {
  const start = sampleCaodiniuGlare(0, -1);
  const peakL = sampleCaodiniuGlare(0.45, -1);
  const peakR = sampleCaodiniuGlare(0.45, 1);
  const end = sampleCaodiniuGlare(1, 1);

  assert.equal(start.intensity, 0);
  assert.ok(peakL.gazeX < -0.7 && peakL.headYaw < -0.1, 'left glare turns left');
  assert.ok(peakR.gazeX > 0.7 && peakR.headYaw > 0.1, 'right glare turns right');
  assert.ok(peakR.furrow > 0.6, 'glare narrows brow');
  assert.equal(Math.sign(peakL.asymBrow), -1);
  assert.equal(Math.sign(peakR.asymBrow), 1);
  assert.equal(end.intensity, 0);
});

test('sampleCaodiniuRuminate stays cleanly bounded and returns to zero at endpoints', () => {
  const s0 = sampleCaodiniuRuminate(0);
  const sMid = sampleCaodiniuRuminate(0.375);
  const s1 = sampleCaodiniuRuminate(1);
  assert.equal(s0.chewAmt, 0);
  assert.ok(sMid.chewAmt > 0.45 && sMid.chewAmt <= 1);
  assert.ok(Math.abs(sMid.jawShiftX) <= 0.7);
  assert.equal(s1.chewAmt, 0);
});

test('caodiniu idle pool excludes cat-only behaviors and includes emoSigh, sideGlare, and ruminate', () => {
  const shortPool = getCaodiniuIdlePool(4);
  const longPool = getCaodiniuIdlePool(10);

  assert.ok(shortPool.includes('emoSigh'));
  assert.ok(shortPool.includes('sideGlare'));
  assert.ok(shortPool.includes('ruminate'));
  assert.ok(longPool.includes('stretch'));
  assert.equal((longPool as readonly string[]).includes('groom'), false);
  assert.equal((longPool as readonly string[]).includes('knead'), false);
});

test('shapeCaodiniuHeadPose preserves earnest deadpan chin tuck while damping excess feline roll', () => {
  const shaped = shapeCaodiniuHeadPose({
    yaw: 0.30,
    pitch: 0.0,
    roll: 0.25,
    crossAmt: 0,
    petActive: false,
    sleepAmt: 0,
  });
  assert.ok(shaped.yaw < 0.30 && shaped.yaw > 0.20);
  assert.ok(shaped.pitch > 0.015, 'resting pitch should carry subtle serious chin tuck');
  assert.ok(shaped.roll < 0.25);
});
