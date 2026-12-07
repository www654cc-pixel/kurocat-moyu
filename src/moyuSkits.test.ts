import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MoyuSkitDirector, type MoyuSkitFrame, type MoyuSkitId } from './moyuSkits';

const LINES = ['A', 'B', 'C', 'D'] as const;
const STEP = 1 / 30;

function untilId(d: MoyuSkitDirector, id: MoyuSkitId, maxSec = 25): MoyuSkitFrame {
  for (let t = 0; t < maxSec; t += STEP) {
    const f = d.update(STEP, true);
    if (f.id === id) return f;
  }
  throw new Error(`skit ${id} never started within ${maxSec}s`);
}

function advance(d: MoyuSkitDirector, seconds: number): MoyuSkitFrame {
  let f: MoyuSkitFrame | null = null;
  for (let t = 0; t < seconds; t += STEP) f = d.update(STEP, true);
  return f!;
}

test('inactive director stays at doze with zeroed parameters', () => {
  const d = new MoyuSkitDirector(true, LINES);
  const f = d.update(1, false);
  assert.equal(f.id, 'doze');
  assert.equal(f.peek, 0);
  assert.equal(f.sip, 0);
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
    untilId(d, 'sip');
    f = advance(d, 2.6);
    assert.equal(f.id, 'sip');
    assert.ok(f.sip > 0.9, `sip=${f.sip}`);
    assert.ok(f.sipTilt > 0.9, `sipTilt=${f.sipTilt}`);
    assert.ok(f.satisfy > 0.8, `satisfy=${f.satisfy}`);
    assert.equal(f.suppressZzz, true);
    // Sip ends cleanly: cup back on the desk
    f = untilId(d, 'peek'); // rng 0 → peek again after sip
    assert.equal(f.sip, 0);
    assert.equal(f.sipTilt, 0);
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
