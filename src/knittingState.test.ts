import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_KNITTING_PERSISTED,
  KNITTING_TARGET_SECONDS,
  applyKnittingEngineSnapshot,
  buildKnittingSnapshot,
  computeKnittingPoseTargets,
  computeSantaHatBubbleLayout,
  mergeKnittingPersisted,
  normalizeKnittingPersisted,
  normalizeOverlayRectForWindow,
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

test('santa hat bubble layout clamps safely inside viewport and stacks cleanly above agent bubbles', () => {
  // Compact pet window (e.g. 240x200) where a 2-line bubble (56px) would previously clip past top (y < 0)
  const compact = computeSantaHatBubbleLayout({
    stageHeight: 200,
    windowHeight: 200,
    appliedHeadroomPx: 0,
    desiredAnchorBottomPx: 172,
    builtInHeadroomPx: 22,
    agentVisible: false,
    agentStackHeight: 0,
    bubbleHeight: 56,
    stageWidth: 220,
    minStageWidthForBubble: 280,
    handoverActive: false,
    topMargin: 6,
  });
  const compactTop = 200 - compact.bottomPx - 56;
  assert.ok(compactTop >= 6, `compact top must stay >= 6px (got ${compactTop})`);
  assert.equal(compact.stackedAboveAgent, false);
  assert.equal(compact.neededHeadroomLog, 34); // 56 - 22
  assert.equal(compact.neededHorizLog, 60); // 280 - 220

  // Stacked above active AI companion bubble with headroom already expanded
  const stacked = computeSantaHatBubbleLayout({
    stageHeight: 360,
    windowHeight: 410,
    appliedHeadroomPx: 50,
    desiredAnchorBottomPx: 306,
    builtInHeadroomPx: 48,
    agentVisible: true,
    agentStackHeight: 32,
    bubbleHeight: 34,
    stageWidth: 360,
    minStageWidthForBubble: 280,
    handoverActive: false,
    topMargin: 6,
  });
  assert.equal(stacked.stackedAboveAgent, true);
  assert.equal(stacked.bottomPx, 344); // 306 + 32 + 6
  const stackedTop = 410 - stacked.bottomPx - 34;
  assert.ok(stackedTop >= 6, `stacked top must stay >= 6px (got ${stackedTop})`);
  assert.equal(stacked.neededHeadroomLog, 24); // (34 + 32 + 6) - 48
  assert.equal(stacked.neededHorizLog, 0);
});

test('normalizeOverlayRectForWindow pads and clamps fixed overlays into full-window hit coords', () => {
  const norm = normalizeOverlayRectForWindow(
    { left: 20, top: 4, right: 260, bottom: 38, width: 240, height: 34 },
    280,
    240,
    6,
  );
  assert.ok(norm !== null);
  assert.equal(norm[0], 14 / 280);
  assert.equal(norm[1], 0); // clamped at top edge (4 - 6 -> 0)
  assert.equal(norm[2], 266 / 280);
  assert.equal(norm[3], 44 / 240);

  // Hidden / collapsed rects are rejected
  assert.equal(
    normalizeOverlayRectForWindow(
      { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 },
      300,
      300,
    ),
    null,
  );
});

test('applyKnittingEngineSnapshot preserves dismissed santa hat bubble across stale callbacks', () => {
  const unlockedNotDismissed = normalizeKnittingPersisted({
    totalSeconds: KNITTING_TARGET_SECONDS,
    santaHatUnlocked: true,
    wearSantaHat: true,
    santaHatBubbleDismissed: false,
  });

  // First-time unlock from pre-unlock state shows the bubble
  const firstUnlock = applyKnittingEngineSnapshot(
    DEFAULT_KNITTING_PERSISTED,
    unlockedNotDismissed,
    'unlock',
  );
  assert.equal(firstUnlock.santaHatUnlocked, true);
  assert.equal(firstUnlock.santaHatBubbleDismissed, false);

  // Once user dismisses the bubble, stale engine snapshots cannot re-open it
  const dismissed = { ...firstUnlock, santaHatBubbleDismissed: true };
  for (const reason of ['progress', 'hat', 'stop', 'start', 'unlock']) {
    const after = applyKnittingEngineSnapshot(dismissed, unlockedNotDismissed, reason);
    assert.equal(
      after.santaHatBubbleDismissed,
      true,
      `reason="${reason}" must never un-dismiss the santa hat bubble`,
    );
  }
});
