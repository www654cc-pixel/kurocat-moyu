import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_KNITTING_PERSISTED,
  KNITTING_TARGET_SECONDS,
  buildKnittingSnapshot,
  computeKnittingPoseTargets,
  mergeKnittingPersisted,
  normalizeKnittingPersisted,
} from './knittingState';

test('knitting state normalizes, unlocks at target, and merges monotonically', () => {
  const fresh = normalizeKnittingPersisted(null);
  assert.deepEqual(fresh, DEFAULT_KNITTING_PERSISTED);

  const mid = mergeKnittingPersisted(fresh, { totalSeconds: 1800, sessionsCount: 2 });
  assert.equal(mid.totalSeconds, 1800);
  assert.equal(mid.santaHatUnlocked, false);
  assert.equal(mid.wearSantaHat, false);

  // Regressing totalSeconds or sessionsCount never rewinds progress
  const merged = mergeKnittingPersisted(mid, { totalSeconds: 300, sessionsCount: 1 });
  assert.equal(merged.totalSeconds, 1800);
  assert.equal(merged.sessionsCount, 2);

  // Reaching 90 minutes unlocks the Santa Hat and enables wearing
  const unlocked = mergeKnittingPersisted(merged, {
    totalSeconds: KNITTING_TARGET_SECONDS,
    wearSantaHat: true,
  });
  assert.equal(unlocked.santaHatUnlocked, true);
  assert.equal(unlocked.wearSantaHat, true);

  const snap = buildKnittingSnapshot(unlocked, { active: false, sessionSeconds: 0 });
  assert.equal(snap.stage, 3);
  assert.equal(snap.progress, 1);
});

test('knitting pose animates both paws above keyboard and keeps yarn ball clear of coffee cup', () => {
  const homePos = { x: 0.02, y: 0, z: -0.02 };
  const samples = Array.from({ length: 16 }, (_, i) =>
    computeKnittingPoseTargets(homePos, (i / 16) * Math.PI * 2, { coffeeCupVisible: true }),
  );

  const rangeOf = (vals: number[]) => Math.max(...vals) - Math.min(...vals);

  // Right paw performs active stitch motion (clearly visible sweep & lift, never frozen!)
  assert.ok(rangeOf(samples.map((s) => s.pawR.x)) > 0.08, 'right paw X must animate');
  assert.ok(rangeOf(samples.map((s) => s.pawR.y)) > 0.09, 'right paw Y must animate');
  assert.ok(rangeOf(samples.map((s) => s.pawR.z)) > 0.07, 'right paw Z must animate');

  // Left paw provides lively counterweight motion
  assert.ok(rangeOf(samples.map((s) => s.pawL.x)) > 0.03, 'left paw X must animate');
  assert.ok(rangeOf(samples.map((s) => s.pawL.y)) > 0.025, 'left paw Y must animate');
  assert.ok(rangeOf(samples.map((s) => s.pawL.z)) > 0.03, 'left paw Z must animate');

  // Every sample stays strictly above keyboard keycaps (~0.183) and clear of cat chest (~0.54)
  for (const s of samples) {
    assert.ok(s.pawL.y > 0.42 && s.pawR.y > 0.42, 'paws stay well above keyboard');
    assert.ok(s.pawL.z > homePos.z + 0.78 && s.pawR.z > homePos.z + 0.78, 'paws stay clear of chest');
    assert.ok(s.stitchCenter.y > 0.62 && s.stitchCenter.y < 0.76, 'stitch crossing sits clear of collar tag');
  }

  // Yarn ball must clear Moyu coffee cup across 65 / 98 / 108 keyboard layouts (radius sum ~0.37)
  const coffeeHomes = [
    { x: -1.18, z: 0.44 }, // 65-key / macbook
    { x: -1.34, z: 0.44 }, // 98-key
    { x: -1.48, z: 0.44 }, // 108-key
  ];
  const yarn = samples[0].yarnHome;
  for (const cup of coffeeHomes) {
    const dist = Math.hypot(yarn.x - cup.x, yarn.z - cup.z);
    assert.ok(dist >= 0.48, `yarn ball must clear coffee cup (got dist=${dist.toFixed(3)})`);
  }

  // Yarn ball must also clear cat hip (~0.55 + 0.185 = 0.735)
  const hipDist = Math.hypot(yarn.x - homePos.x, yarn.z - homePos.z);
  assert.ok(hipDist >= 0.80, `yarn ball must clear cat hip (got dist=${hipDist.toFixed(3)})`);
});
