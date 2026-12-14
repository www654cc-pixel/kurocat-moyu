import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeOffWorkCountdown,
  computePaydayCountdown,
  createInitialOffWorkRitualState,
  markOffWorkCelebrated,
  nextPiggyScreenMode,
  stepOffWorkRitualState,
} from './moyuCountdown';

test('computeOffWorkCountdown handles before work, working, lunch, pre-offwork, and offwork', () => {
  const base = {
    workStartMinute: 9 * 60,
    workEndMinute: 18 * 60,
    lunchEnabled: true,
    lunchStartMinute: 12 * 60,
    lunchEndMinute: 13 * 60,
  };

  const before = computeOffWorkCountdown({ ...base, secOfDay: 8 * 3600 + 30 * 60 });
  assert.equal(before.phase, 'before_work');
  assert.equal(before.isOffWork, false);
  assert.equal(before.remainingSeconds, 1800);
  assert.equal(before.formattedCompact, '30:00');

  const lunch = computeOffWorkCountdown({ ...base, secOfDay: 12 * 3600 + 15 * 60 });
  assert.equal(lunch.phase, 'lunch');
  assert.equal(lunch.isPreOffWork, false);

  const pre = computeOffWorkCountdown({ ...base, secOfDay: 17 * 3600 + 56 * 60 });
  assert.equal(pre.phase, 'pre_offwork');
  assert.equal(pre.isPreOffWork, true);
  assert.equal(pre.remainingSeconds, 240);
  assert.equal(pre.formattedCompact, '04:00');

  const off = computeOffWorkCountdown({ ...base, secOfDay: 18 * 3600 + 5 });
  assert.equal(off.phase, 'offwork');
  assert.equal(off.isOffWork, true);
  assert.equal(off.remainingSeconds, 0);
});

test('computePaydayCountdown handles same day, upcoming day, next month, and Feb clamping', () => {
  const sameDay = computePaydayCountdown(new Date(2026, 11, 15, 10, 0), 15);
  assert.equal(sameDay.isPaydayToday, true);
  assert.equal(sameDay.daysLeft, 0);

  const beforePayday = computePaydayCountdown(new Date(2026, 11, 7, 10, 0), 15);
  assert.equal(beforePayday.daysLeft, 8);
  assert.equal(beforePayday.nextPaydayIso, '2026-12-15');

  // After payday -> rolls to next month
  const afterPayday = computePaydayCountdown(new Date(2026, 11, 20, 10, 0), 10);
  assert.equal(afterPayday.nextPaydayIso, '2027-01-10');
  assert.equal(afterPayday.daysLeft, 21);

  // Payday 31 in Feb 2026 (28 days) clamps to Feb 28
  const febClamp = computePaydayCountdown(new Date(2026, 1, 20, 10, 0), 31);
  assert.equal(febClamp.nextPaydayIso, '2026-02-28');
  assert.equal(febClamp.daysLeft, 8);
});

test('nextPiggyScreenMode cycles cleanly through all three screen modes', () => {
  assert.equal(nextPiggyScreenMode('earnings'), 'offwork');
  assert.equal(nextPiggyScreenMode('offwork'), 'payday');
  assert.equal(nextPiggyScreenMode('payday'), 'earnings');
});

test('stepOffWorkRitualState does not fire retroactively on late-night launch', () => {
  const init = createInitialOffWorkRitualState();
  const r = stepOffWorkRitualState(init, {
    todayIso: '2026-12-13',
    workEndMinute: 18 * 60,
    offwork: { isPreOffWork: false, isOffWork: true },
    enabled: true,
    suppressed: false,
  });
  assert.equal(r.triggerOffWorkCelebrate, false);
  assert.equal(r.showPreOffWorkToast, false);
  assert.equal(r.next.prevWasOffWork, true);
});

test('stepOffWorkRitualState preserves pending off-work celebration across temporary suppression', () => {
  let state = createInitialOffWorkRitualState();
  // Baseline during work at 17:54
  state = stepOffWorkRitualState(state, {
    todayIso: '2026-12-13',
    workEndMinute: 18 * 60,
    offwork: { isPreOffWork: false, isOffWork: false },
    enabled: true,
    suppressed: false,
  }).next;

  // At 18:00:00 user is typing a password (suppressed = true) -> should NOT swallow transition
  const suppressedRes = stepOffWorkRitualState(state, {
    todayIso: '2026-12-13',
    workEndMinute: 18 * 60,
    offwork: { isPreOffWork: false, isOffWork: true },
    enabled: true,
    suppressed: true,
  });
  assert.equal(suppressedRes.triggerOffWorkCelebrate, false);
  assert.equal(suppressedRes.next.prevWasOffWork, false);

  // At 18:00:03 suppression ends -> off-work celebration fires cleanly once
  const resumedRes = stepOffWorkRitualState(suppressedRes.next, {
    todayIso: '2026-12-13',
    workEndMinute: 18 * 60,
    offwork: { isPreOffWork: false, isOffWork: true },
    enabled: true,
    suppressed: false,
  });
  assert.equal(resumedRes.triggerOffWorkCelebrate, true);
  assert.equal(resumedRes.shouldPersistCelebratedDate, true);
  assert.equal(resumedRes.next.celebratedDate, '2026-12-13');

  // Next tick does not re-trigger
  const repeatRes = stepOffWorkRitualState(resumedRes.next, {
    todayIso: '2026-12-13',
    workEndMinute: 18 * 60,
    offwork: { isPreOffWork: false, isOffWork: true },
    enabled: true,
    suppressed: false,
  });
  assert.equal(repeatRes.triggerOffWorkCelebrate, false);
});

test('stepOffWorkRitualState avoids false trigger on workEndMinute edit and allows rescheduled clock-out', () => {
  let state = createInitialOffWorkRitualState();
  // Working at 17:30 with workEndMinute = 19:00
  state = stepOffWorkRitualState(state, {
    todayIso: '2026-12-13',
    workEndMinute: 19 * 60,
    offwork: { isPreOffWork: false, isOffWork: false },
    enabled: true,
    suppressed: false,
  }).next;

  // User edits workEndMinute earlier to 17:00 while it is 17:30 -> should NOT blast confetti mid-edit
  const editedEarlier = stepOffWorkRitualState(state, {
    todayIso: '2026-12-13',
    workEndMinute: 17 * 60,
    offwork: { isPreOffWork: false, isOffWork: true },
    enabled: true,
    suppressed: false,
  });
  assert.equal(editedEarlier.triggerOffWorkCelebrate, false);
  assert.equal(editedEarlier.next.prevWasOffWork, true);

  // Now simulate already celebrated at 18:00, then user pushes workEndMinute later to 19:30
  state = markOffWorkCelebrated(editedEarlier.next, '2026-12-13');
  const editedLater = stepOffWorkRitualState(state, {
    todayIso: '2026-12-13',
    workEndMinute: 19 * 60 + 30,
    offwork: { isPreOffWork: false, isOffWork: false },
    enabled: true,
    suppressed: false,
  });
  assert.equal(editedLater.next.celebratedDate, '');
  assert.equal(editedLater.next.prevWasOffWork, false);

  // When 19:30 actually arrives, celebration fires properly
  const rescheduledHit = stepOffWorkRitualState(editedLater.next, {
    todayIso: '2026-12-13',
    workEndMinute: 19 * 60 + 30,
    offwork: { isPreOffWork: false, isOffWork: true },
    enabled: true,
    suppressed: false,
  });
  assert.equal(rescheduledHit.triggerOffWorkCelebrate, true);
});

test('markOffWorkCelebrated deduplicates kuro-moyu-day-complete against the 1s off-work banner', () => {
  let state = createInitialOffWorkRitualState();
  state = stepOffWorkRitualState(state, {
    todayIso: '2026-12-13',
    workEndMinute: 18 * 60,
    offwork: { isPreOffWork: true, isOffWork: false },
    enabled: true,
    suppressed: false,
  }).next;

  // Rust emits kuro-moyu-day-complete right at 18:00:00 and opens the receipt modal
  state = markOffWorkCelebrated(state, '2026-12-13');

  // 1s ticker fires right after -> must NOT trigger duplicate off-work banner
  const tickRes = stepOffWorkRitualState(state, {
    todayIso: '2026-12-13',
    workEndMinute: 18 * 60,
    offwork: { isPreOffWork: false, isOffWork: true },
    enabled: true,
    suppressed: false,
  });
  assert.equal(tickRes.triggerOffWorkCelebrate, false);
});

