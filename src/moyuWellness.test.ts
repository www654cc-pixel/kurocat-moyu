import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialWellnessState,
  endWellnessBreakEarly,
  normalizeWellnessConfig,
  snoozeWellnessPrompt,
  startWellnessBreak,
  tickWellnessState,
} from './moyuWellness';

test('wellness timer triggers prompt after work interval, runs break countdown, and restores working', () => {
  const cfg = normalizeWellnessConfig({ enabled: true, intervalMinutes: 45, breakMinutes: 5 });
  let st = createInitialWellnessState('2026-12-07');

  // 44 min working -> no prompt yet
  let res = tickWellnessState(st, cfg, {
    dtSeconds: 44 * 60,
    todayIso: '2026-12-07',
    isWorkingNow: true,
    suppressed: false,
  });
  assert.equal(res.event.type, 'none');
  assert.equal(res.next.phase, 'working');

  // +1 min -> prompt due (hydrate first)
  res = tickWellnessState(res.next, cfg, {
    dtSeconds: 60,
    todayIso: '2026-12-07',
    isWorkingNow: true,
    suppressed: false,
  });
  assert.equal(res.event.type, 'prompt_due');
  if (res.event.type === 'prompt_due') {
    assert.equal(res.event.kind, 'hydrate');
  }
  assert.equal(res.next.phase, 'prompting');

  // Start timed break (was working, so autoStartedMoyu = true)
  st = startWellnessBreak(res.next, cfg, false);
  assert.equal(st.phase, 'on_break');
  assert.equal(st.breakRemainingSeconds, 300);
  assert.equal(st.autoStartedMoyu, true);

  // Tick full 5 minutes -> finishes break & restores working mode, rotates to 'eyes'
  res = tickWellnessState(st, cfg, {
    dtSeconds: 300,
    todayIso: '2026-12-07',
    isWorkingNow: false,
    suppressed: false,
  });
  assert.equal(res.event.type, 'break_finished');
  if (res.event.type === 'break_finished') {
    assert.equal(res.event.shouldRestoreWorking, true);
    assert.equal(res.event.completedBreaksToday, 1);
  }
  assert.equal(res.next.phase, 'working');
  assert.equal(res.next.currentKind, 'eyes');
});

test('snooze delays prompt and early break finish restores state properly', () => {
  const cfg = normalizeWellnessConfig({ enabled: true, intervalMinutes: 30, breakMinutes: 3 });
  let st = createInitialWellnessState('2026-12-07');
  st = { ...st, phase: 'prompting' };

  const snoozed = snoozeWellnessPrompt(st, 10);
  assert.equal(snoozed.phase, 'working');
  assert.equal(snoozed.snoozeRemainingSeconds, 600);

  const after5m = tickWellnessState(snoozed, cfg, {
    dtSeconds: 300,
    todayIso: '2026-12-07',
    isWorkingNow: true,
    suppressed: false,
  });
  assert.equal(after5m.event.type, 'none');

  const after10m = tickWellnessState(after5m.next, cfg, {
    dtSeconds: 300,
    todayIso: '2026-12-07',
    isWorkingNow: true,
    suppressed: false,
  });
  assert.equal(after10m.event.type, 'prompt_due');

  const onBreak = startWellnessBreak(after10m.next, cfg, true);
  assert.equal(onBreak.autoStartedMoyu, false);
  const ended = endWellnessBreakEarly(onBreak);
  assert.equal(ended.shouldRestoreWorking, false);
  assert.equal(ended.next.phase, 'working');
});
