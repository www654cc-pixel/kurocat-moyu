import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  MoyuSkitDirector,
  computeSipLiftArc,
  getCoffeeCupSipProfile,
  type MoyuSkitFrame,
  type MoyuSkitId,
} from './moyuSkits';
import { MOYU_COFFEE_CUP_STYLES } from './moyuVisualTypes';

const LINES = ['A', 'B', 'C', 'D'] as const;
const STEP = 1 / 30;

function untilId(
  d: MoyuSkitDirector,
  id: MoyuSkitId,
  maxSec = 25,
  allowSip = true,
): MoyuSkitFrame {
  for (let t = 0; t < maxSec; t += STEP) {
    const f = d.update(STEP, true, { allowSip });
    if (f.id === id) return f;
  }
  throw new Error(`skit ${id} never started within ${maxSec}s`);
}

function advance(d: MoyuSkitDirector, seconds: number, allowSip = true): MoyuSkitFrame {
  let f: MoyuSkitFrame | null = null;
  for (let t = 0; t < seconds; t += STEP) f = d.update(STEP, true, { allowSip });
  return f!;
}

test('inactive director stays at doze with zeroed parameters', () => {
  const d = new MoyuSkitDirector(true, LINES);
  const f = d.update(1, false);
  assert.equal(f.id, 'doze');
  assert.equal(f.peek, 0);
  assert.equal(f.sip, 0);
  assert.equal(f.sipGrip, 0);
  assert.equal(f.dream, null);
  assert.equal(f.suppressZzz, false);
});

test('deterministic cycle: doze → peek (scan left/right) → sip → no immediate repeat', () => {
  const orig = Math.random;
  Math.random = () => 0; // first pool entry; doze gaps = 4s in fast mode
  try {
    const d = new MoyuSkitDirector(true, LINES);
    const first = untilId(d, 'peek');
    assert.ok(first);
    // Mid-peek: mask fully lifted, glancing left, Zzz paused
    let f = advance(d, 1.4);
    assert.equal(f.id, 'peek');
    assert.ok(f.peek > 0.8, `peek=${f.peek}`);
    assert.ok(f.look < -0.5, `look=${f.look}`);
    assert.equal(f.suppressZzz, true);
    // Then glancing right
    f = advance(d, 1.6);
    assert.equal(f.id, 'peek');
    assert.ok(f.look > 0.5, `look=${f.look}`);
    // Sip next (never the same skit twice in a row)
    const sipStart = untilId(d, 'sip');
    assert.ok(sipStart.sipGrip >= sipStart.sip);
    // Early reach: paw reaches cup before cup leaves coaster
    const fReach = advance(d, 0.45);
    assert.equal(fReach.id, 'sip');
    assert.ok(fReach.sipGrip > 0.45 && fReach.sip < 0.05, `sipGrip=${fReach.sipGrip}, sip=${fReach.sip}`);
    // Mid sip: full lift & tilt
    f = advance(d, 2.2);
    assert.equal(f.id, 'sip');
    assert.ok(f.sip > 0.9, `sip=${f.sip}`);
    assert.ok(f.sipGrip > 0.99, `sipGrip=${f.sipGrip}`);
    assert.ok(f.sipTilt > 0.9, `sipTilt=${f.sipTilt}`);
    assert.ok(f.satisfy > 0.8, `satisfy=${f.satisfy}`);
    assert.equal(f.suppressZzz, true);
    // Sip ends cleanly: cup back on the desk
    f = untilId(d, 'peek'); // rng 0 → peek again after sip
    assert.equal(f.sip, 0);
    assert.equal(f.sipGrip, 0);
    assert.equal(f.sipTilt, 0);
  } finally {
    Math.random = orig;
  }
});

test('allowSip: false excludes sip skit and aborts sip cleanly if disabled', () => {
  const orig = Math.random;
  Math.random = () => 0.45; // normally picks middle item ('sip')
  try {
    const d = new MoyuSkitDirector(true, LINES);
    const seen = new Set<MoyuSkitId>();
    for (let t = 0; t < 30; t += STEP) {
      const f = d.update(STEP, true, { allowSip: false });
      seen.add(f.id);
    }
    assert.equal(seen.has('sip'), false);
    assert.ok(seen.has('peek') || seen.has('dream'));

    // Also cancels active sip cleanly if cup is hidden mid-skit
    d.reset();
    untilId(d, 'sip', 25, true);
    advance(d, 1.5, true);
    const aborted = d.update(STEP, true, { allowSip: false });
    assert.equal(aborted.id, 'doze');
    assert.equal(aborted.sip, 0);
    assert.equal(aborted.sipGrip, 0);
  } finally {
    Math.random = orig;
  }
});

test('dream skit shows a mumble line inside its window and clears it afterwards', () => {
  const orig = Math.random;
  Math.random = () => 0.99; // last pool entry → dream; line index 3 → 'D'
  try {
    const d = new MoyuSkitDirector(true, LINES);
    untilId(d, 'dream');
    const f = advance(d, 1.0);
    assert.equal(f.id, 'dream');
    assert.equal(f.dream, 'D');
    // After the skit the bubble is gone and we are back to dozing
    const end = advance(d, 6.1);
    assert.equal(end.id, 'doze');
    assert.equal(end.dream, null);
    const next = untilId(d, 'dream'); // rng .99 → dream again after doze
    assert.ok(next);
  } finally {
    Math.random = orig;
  }
});

test('deactivating mid-skit resets immediately', () => {
  const orig = Math.random;
  Math.random = () => 0;
  try {
    const d = new MoyuSkitDirector(true, LINES);
    untilId(d, 'peek');
    advance(d, 1.4);
    const f = d.update(STEP, false);
    assert.equal(f.id, 'doze');
    assert.equal(f.peek, 0);
  } finally {
    Math.random = orig;
  }
});

test('all 5 cup styles keep left-paw grip outside vessel body with outward normal and valid lift arc', () => {
  for (const style of MOYU_COFFEE_CUP_STYLES) {
    const p = getCoffeeCupSipProfile(style);
    const radialDist = Math.hypot(p.gripLocal[0], p.gripLocal[2]);
    // Grip surface must stay on or outside vessel cylinder (with paw pad offset pushing further outward)
    assert.ok(
      radialDist >= p.vesselRadius - 0.004,
      `${style} grip radial ${radialDist.toFixed(3)} clips inside vesselRadius ${p.vesselRadius}`,
    );
    assert.ok(p.gripLocal[0] < 0, `${style} left-paw grip should sit on -X side`);
    assert.ok(p.gripNormal[0] < -0.5, `${style} grip normal should point outward -X`);
    const nLen = Math.hypot(p.gripNormal[0], p.gripNormal[1], p.gripNormal[2]);
    assert.ok(Math.abs(nLen - 1) < 0.01, `${style} gripNormal length=${nLen}`);
    assert.ok(p.drinkLocal[1] > 0.18, `${style} drink rim height too low`);
  }
  assert.equal(computeSipLiftArc(0), 0);
  assert.ok(computeSipLiftArc(0.5) > 0.08);
  assert.ok(computeSipLiftArc(1) < 1e-6);
});

